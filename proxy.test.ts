import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { proxy } from "./proxy";

const POLICY = "content-security-policy";
/** Where Next's proxy response carries a header on to the page. */
const PASSED_ON = `x-middleware-request-${POLICY}`;
const SUPABASE = "http://login.example.com";

/** A request with no session, so the check answers without the network. */
function ask(path: string, headers: Record<string, string> = {}) {
  return proxy(new NextRequest(`http://localhost:3100${path}`, { headers }));
}

function nonceIn(policy: string | null): string | undefined {
  return /'nonce-([^']+)'/.exec(policy ?? "")?.[1];
}

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", SUPABASE);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "made-up-key");
  vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("a visitor with no session cookie", () => {
  it.each(["/", "/manifest.webmanifest", "/overview"])(
    "is answered at %s without a call to the login service",
    async (path) => {
      const network = vi.fn(async () => new Response("{}"));
      vi.stubGlobal("fetch", network);

      await ask(path);

      expect(network).not.toHaveBeenCalled();
    },
  );
});

describe("the security policy", () => {
  it("is on a page, and passed on so Next puts its nonce on the scripts", async () => {
    const response = await ask("/login");

    const policy = response.headers.get(POLICY);
    expect(nonceIn(policy)).toBeTruthy();
    expect(response.headers.get(PASSED_ON)).toBe(policy);
  });

  it("is on a redirect", async () => {
    const response = await ask("/budget");

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost:3100/login");
    expect(nonceIn(response.headers.get(POLICY))).toBeTruthy();
  });

  it("is on the outage page, and passed on to it", async () => {
    // An expired session, and a login service that answers with an error.
    vi.stubGlobal("fetch", async () => new Response("down", { status: 540 }));
    vi.useFakeTimers();
    const session = JSON.stringify({
      access_token: "made-up",
      refresh_token: "made-up",
      token_type: "bearer",
      expires_in: 3600,
      expires_at: 1,
      user: { id: "made-up" },
    });
    const cookie = `sb-login-auth-token=base64-${Buffer.from(session).toString("base64url")}`;

    try {
      const answer = ask("/budget", { cookie, accept: "text/html" });
      await vi.advanceTimersByTimeAsync(3_000);
      const response = await answer;

      expect(response.status).toBe(503);
      const policy = response.headers.get(POLICY);
      expect(nonceIn(policy)).toBeTruthy();
      expect(response.headers.get(PASSED_ON)).toBe(policy);
    } finally {
      vi.useRealTimers();
    }
  });

  it("has a new nonce for every request", async () => {
    const [first, second] = await Promise.all([ask("/login"), ask("/login")]);

    expect(nonceIn(first.headers.get(POLICY))).not.toBe(nonceIn(second.headers.get(POLICY)));
  });

  it("replaces a policy the request came with, so nobody can choose the nonce", async () => {
    const response = await ask("/login", { [POLICY]: "script-src 'nonce-chosen'" });

    expect(response.headers.get(PASSED_ON)).not.toContain("chosen");
    expect(response.headers.get(PASSED_ON)).toBe(response.headers.get(POLICY));
  });

  it.each([
    ["Supabase alone without a Sentry key", "", ["'self'", SUPABASE]],
    [
      "Sentry too once there's a key",
      "https://0123456789abcdef@o0.ingest.example.com/1",
      ["'self'", SUPABASE, "https://o0.ingest.example.com"],
    ],
  ])("lets the browser connect to %s", async (_name, key, sources) => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", key);
    const policy = (await ask("/login")).headers.get(POLICY) ?? "";

    expect(policy).toContain(`; connect-src ${sources.join(" ")}; `);
  });

  it("isn't sent in development, where React needs eval", async () => {
    vi.stubEnv("NODE_ENV", "development");

    for (const path of ["/login", "/budget"]) {
      const response = await ask(path);
      expect(response.headers.has(POLICY), path).toBe(false);
      expect(response.headers.has(PASSED_ON), path).toBe(false);
    }
  });
});
