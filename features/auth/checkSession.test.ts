import { createServerClient } from "@supabase/ssr";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { checkSession } from "./checkSession";
import type { AuthReader } from "./readAuthStage";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const never = () => new Promise<never>(() => {});

function after<T>(ms: number, value: T): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms));
}

const claims = (aal: string) => ({ data: { claims: { aal } }, error: null });
const user = (factors: { status: string }[]) => ({
  data: { user: { factors } },
  error: null,
});

/** Runs the check, and says what it has answered so far. */
function start(auth: AuthReader) {
  const seen: { answer: string | null } = { answer: null };
  void checkSession(() => auth).then((answer) => {
    seen.answer = answer;
  });
  return seen;
}

describe("checkSession", () => {
  it("gives up at 3 seconds when the login service never answers, and not before", async () => {
    const seen = start({ getClaims: never, getUser: never });

    await vi.advanceTimersByTimeAsync(2_999);
    expect(seen.answer).toBeNull();

    await vi.advanceTimersByTimeAsync(1);
    expect(seen.answer).toBe("unchecked");
  });

  it("counts both calls toward the same 3 seconds", async () => {
    const seen = start({
      getClaims: () => after(2_000, claims("aal1")),
      getUser: () => after(2_000, user([])),
    });

    await vi.advanceTimersByTimeAsync(3_000);
    expect(seen.answer).toBe("unchecked");
  });

  it.each<{
    stage: string;
    first: Awaited<ReturnType<AuthReader["getClaims"]>>;
    factors: { status: string }[];
  }>([
    { stage: "signed-in", first: claims("aal2"), factors: [] },
    { stage: "needs-mfa-code", first: claims("aal1"), factors: [{ status: "verified" }] },
    { stage: "needs-mfa-setup", first: claims("aal1"), factors: [] },
    { stage: "signed-out", first: { data: null, error: null }, factors: [] },
  ])("passes on $stage when the answer comes in time", async ({ stage, first, factors }) => {
    const seen = start({
      getClaims: () => after(1_000, first),
      getUser: () => after(1_000, user(factors)),
    });

    await vi.advanceTimersByTimeAsync(2_000);
    expect(seen.answer).toBe(stage);
  });

  it("leaves no timer running after an answer", async () => {
    await checkSession(() => ({
      getClaims: async () => claims("aal2"),
      getUser: never,
    }));

    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("checkSession with Supabase's own client", () => {
  const HOST = "http://login.example.com";
  const COOKIE = "sb-login-auth-token";

  /** A saved session as the browser's cookie holds it. */
  function savedSession(secondsLeft: number): { name: string; value: string }[] {
    const session = {
      access_token: "not-a-real-token",
      refresh_token: "made-up",
      token_type: "bearer",
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + secondsLeft,
    };
    const value = Buffer.from(JSON.stringify(session)).toString("base64url");
    return [{ name: COOKIE, value: `base64-${value}` }];
  }

  /** Counts the requests that leave, as a real fetch would: never after a stop. */
  function stubNetwork(answer: () => Promise<Response>): { sent: string[] } {
    const network = { sent: [] as string[] };
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      init?.signal?.throwIfAborted();
      network.sent.push(String(input));
      return answer();
    });
    return network;
  }

  function check(cookies: { name: string; value: string }[], stored: string[] = []) {
    return checkSession(
      (limitedFetch) =>
        createServerClient(HOST, "made-up-key", {
          cookies: {
            getAll: () => cookies,
            setAll: (changed) => {
              stored.push(...changed.map(({ name }) => name));
            },
          },
          global: { fetch: limitedFetch },
        }).auth,
    );
  }

  it("sends nothing more once it has given up on an expired session", async () => {
    const network = stubNetwork(async () => {
      throw new TypeError("fetch failed");
    });
    const stored: string[] = [];
    const answer = check(savedSession(-60), stored);

    await vi.advanceTimersByTimeAsync(3_000);
    expect(await answer).toBe("unchecked");
    const sent = network.sent.length;
    expect(sent).toBeGreaterThan(1);
    expect(network.sent[0]).toContain("/token?grant_type=refresh_token");

    await vi.advanceTimersByTimeAsync(60_000);
    expect(network.sent).toHaveLength(sent);
    // The session stays in the browser, so Try Again can still use it.
    expect(stored).toEqual([]);
  });

  // 503 is what Supabase's client knows. 540 is a paused project, 544 a slow gateway,
  // 408 a request that took too long and 429 too many of them.
  it.each([503, 540, 544, 408, 429])("reads a %i as an outage, and keeps the session", async (status) => {
    stubNetwork(async () => Response.json({ message: "made up" }, { status }));
    const stored: string[] = [];
    const answer = check(savedSession(-60), stored);

    await vi.advanceTimersByTimeAsync(3_000);
    expect(await answer).toBe("unchecked");
    expect(stored).toEqual([]);
  });

  it("reads a refused session as signed out, not as an outage", async () => {
    stubNetwork(async () =>
      Response.json({ code: 400, error_code: "refresh_token_not_found" }, { status: 400 }),
    );

    expect(await check(savedSession(-60))).toBe("signed-out");
  });

  it("asks nothing when there's no saved session", async () => {
    const network = stubNetwork(never);

    expect(await check([])).toBe("signed-out");
    expect(network.sent).toEqual([]);
  });
});
