import { createBrowserClient } from "@supabase/ssr";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeReporter, ignoreReports } from "@/features/monitoring/__fixtures__/fakeReporter";
import { downloadBackup } from "./downloadBackup";
import { makeBackupInTab } from "./tabSession";

/**
 * Backups in a pretend browser tab, with Supabase's real browser client, a
 * session in its cookie and a clock the test moves. An app page never renews its
 * session by itself, so a tab that made a backup mustn't either.
 */
const URL_BASE = "http://127.0.0.1:54321";
const COOKIE = "sb-127-auth-token";
const HOUR = 60 * 60 * 1000;

type Tab = {
  /** Every call to Supabase's login service. */
  authRequests: string[];
  /** The token each read of a table was sent with. */
  readTokens: Set<string>;
  /** Every cookie written, by name. */
  written: string[];
  /** Runs before each reply about a table. */
  beforeReply: () => void;
  /** Makes every read of a table fail. */
  failReads: boolean;
  show: () => void;
  hide: () => void;
};

let tab: Tab;

function session(token: string) {
  return {
    access_token: token,
    refresh_token: `refresh-${token}`,
    token_type: "bearer",
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: { id: "synthetic-user" },
  };
}

/** One settings row and nothing else, which is enough for a whole backup. */
function reply(url: URL, init?: RequestInit): Response {
  if (url.pathname.startsWith("/auth/")) {
    tab.authRequests.push(`${init?.method} ${url.pathname}${url.search}`);
    return Response.json(session(`token-${tab.authRequests.length + 1}`));
  }
  tab.beforeReply();
  tab.readTokens.add(new Headers(init?.headers).get("authorization") ?? "none");
  if (tab.failReads) return Response.json({ message: "SYNTHETIC" }, { status: 500 });
  const settings = {
    user_id: "synthetic-user",
    base_currency: "USD",
    countries: null,
    backup_attempted_at: null,
    backup_succeeded_at: null,
  };
  const rows = url.pathname.endsWith("/settings") ? [settings] : [];
  const headers = { "content-range": rows.length > 0 ? "0-0/1" : "*/0" };
  return init?.method === "HEAD"
    ? new Response(null, { headers })
    : Response.json(rows, { headers });
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-24T08:00:00Z") });
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", URL_BASE);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "synthetic-key");

  const jar = new Map([
    [
      COOKIE,
      `base64-${Buffer.from(JSON.stringify(session("token-1"))).toString("base64url")}`,
    ],
  ]);
  const page = {
    visibilityState: "visible",
    createElement: () => ({ click() {} }),
    get cookie() {
      return [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
    },
    set cookie(text: string) {
      const [pair] = text.split(";");
      const at = pair.indexOf("=");
      tab.written.push(pair.slice(0, at));
      jar.set(pair.slice(0, at), pair.slice(at + 1));
    },
  };
  const window = Object.assign(new EventTarget(), {
    document: page,
    location: { href: "http://127.0.0.1:3000/settings" },
  });
  const turn = (visibilityState: string) => () => {
    page.visibilityState = visibilityState;
    window.dispatchEvent(new Event("visibilitychange"));
  };
  tab = {
    authRequests: [],
    readTokens: new Set(),
    written: [],
    beforeReply: () => {},
    failReads: false,
    show: turn("visible"),
    hide: turn("hidden"),
  };
  vi.stubGlobal("document", page);
  vi.stubGlobal("window", window);
  vi.stubGlobal("BroadcastChannel", undefined);
  vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) =>
    reply(new URL(input instanceof Request ? input.url : String(input)), init),
  );
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:synthetic");
  vi.spyOn(URL, "revokeObjectURL").mockReturnValue();
  // Supabase warns that a second client shares a page, as each test here makes one.
  vi.spyOn(console, "warn").mockReturnValue();
});

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

/** The tab's one client, made as the app makes it, but new for each test. */
function newClient() {
  return createBrowserClient(URL_BASE, "synthetic-key", { isSingleton: false });
}

async function finish<Value>(work: Promise<Value>): Promise<Value> {
  await vi.advanceTimersByTimeAsync(1000);
  return work;
}

/** Leaves the page open past the token's end, and comes back to the tab twice. */
async function leaveOpen(): Promise<void> {
  await vi.advanceTimersByTimeAsync(2 * HOUR);
  for (let times = 0; times < 2; times += 1) {
    tab.hide();
    await vi.advanceTimersByTimeAsync(60_000);
    tab.show();
    await vi.advanceTimersByTimeAsync(HOUR);
  }
}

describe("a backup with no login session", () => {
  const LOGGED_OUT = "No file was made, because you're logged out. Log in, then try the backup again.";

  it("says so, and reads and reports nothing", async () => {
    // As a log out in another tab leaves it.
    vi.stubGlobal("document", { ...document, cookie: "" });
    const { report, reported } = fakeReporter();

    const result = await finish(makeBackupInTab(newClient(), new Date(), report));

    expect(result).toEqual({ ok: false, message: LOGGED_OUT });
    expect(tab.readTokens.size).toBe(0);
    expect(reported).toEqual([]);
  });

  it("doesn't say so when a session ran out and the login service can't be reached", async () => {
    await vi.advanceTimersByTimeAsync(2 * HOUR);
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("Load failed");
    });

    const backup = makeBackupInTab(newClient(), new Date(), ignoreReports);
    // Supabase's client tries for about 30 seconds.
    await vi.advanceTimersByTimeAsync(2 * 60_000);

    await expect(backup).resolves.toMatchObject({
      ok: false,
      message: expect.stringContaining("Check your connection"),
    });
  });

  it.each([
    [503, "keeps the session, so it's an outage", "Check your connection", true],
    // Supabase's client drops a session that ran out on these, so logged out is true by then.
    [540, "a paused project", LOGGED_OUT, false],
    [544, "a slow gateway", LOGGED_OUT, false],
    [408, "a request that took too long", LOGGED_OUT, false],
    [429, "too many requests", LOGGED_OUT, false],
  ])("says what's true when a session ran out and the server answers %i: %s", async (status, _what, message, kept) => {
    await vi.advanceTimersByTimeAsync(2 * HOUR);
    vi.stubGlobal("fetch", async () => Response.json({ message: "SYNTHETIC" }, { status }));

    const backup = makeBackupInTab(newClient(), new Date(), ignoreReports);
    await vi.advanceTimersByTimeAsync(2 * 60_000);

    await expect(backup).resolves.toMatchObject({ ok: false, message: expect.stringContaining(message) });
    expect(document.cookie.includes("base64-")).toBe(kept);
  });
});

describe("the login session, after a backup in this tab", () => {
  it("is left alone after Back Up, as the button runs it", async () => {
    await expect(finish(downloadBackup())).resolves.toMatchObject({ tone: "done" });

    await leaveOpen();

    expect(tab.authRequests).toEqual([]);
    expect(tab.written).toEqual([]);
  });

  it("is left alone after a backup that failed", async () => {
    tab.failReads = true;
    await expect(finish(makeBackupInTab(newClient(), new Date(), ignoreReports))).resolves.toMatchObject({
      ok: false,
    });

    await leaveOpen();

    expect(tab.authRequests).toEqual([]);
    expect(tab.written).toEqual([]);
  });

  it("is left alone when the tab was hidden and shown again during the backup", async () => {
    // Showing a tab is when Supabase's client starts renewing the session again.
    let replies = 0;
    tab.beforeReply = () => {
      replies += 1;
      if (replies === 3) tab.hide();
      if (replies === 6) tab.show();
    };
    await expect(finish(makeBackupInTab(newClient(), new Date(), ignoreReports))).resolves.toMatchObject({
      ok: true,
    });
    expect(replies).toBeGreaterThan(6);

    await leaveOpen();

    expect(tab.authRequests).toEqual([]);
    expect(tab.written).toEqual([]);
  });

  it("is renewed once by a second backup after it ran out, and then left alone again", async () => {
    const client = newClient();
    await expect(finish(makeBackupInTab(client, new Date(), ignoreReports))).resolves.toMatchObject({ ok: true });
    await leaveOpen();
    expect(tab.readTokens).toEqual(new Set(["Bearer token-1"]));
    tab.readTokens.clear();

    // The renewal a page load would make: the reads need a token that still works.
    await expect(finish(makeBackupInTab(client, new Date(), ignoreReports))).resolves.toMatchObject({ ok: true });
    expect(tab.readTokens).toEqual(new Set(["Bearer token-2"]));
    expect(tab.authRequests).toEqual(["POST /auth/v1/token?grant_type=refresh_token"]);

    await leaveOpen();

    expect(tab.authRequests).toHaveLength(1);
  });
});
