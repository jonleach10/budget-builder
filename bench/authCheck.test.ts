import type { AddressInfo } from "node:net";
import { createClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it } from "vitest";
import { answersEmptyKeySet, EMPTY_KEY_SET, JWKS_PATH, proxyUrl, startLatencyProxy, type AuthMode } from "./latencyProxy.ts";

/**
 * H1: the bench's --auth hs256 must make the app's token check cost what it
 * costs on hosted, where the project signs with a legacy HS256 secret. These
 * run the real supabase-js getClaims() against a pretend Auth server, through
 * the same rule the latency proxy applies, and record what reaches Auth.
 */

const BASE = "http://127.0.0.1:54330";
const USER_ID = "00000000-0000-4000-8000-0000000000aa";

function base64url(bytes: Uint8Array | string): string {
  return Buffer.from(bytes).toString("base64url");
}

function payload(): Record<string, unknown> {
  return {
    sub: USER_ID,
    role: "authenticated",
    aal: "aal2",
    exp: Math.floor(Date.now() / 1000) + 3600,
  };
}

/** A token signed with a new P-256 key, as the sandbox signs, and the key set that holds its public key. */
async function es256Token(kid: string): Promise<{ token: string; keySet: string }> {
  const algorithm = { name: "ECDSA", namedCurve: "P-256" };
  const { privateKey, publicKey } = await crypto.subtle.generateKey(algorithm, true, ["sign", "verify"]);
  const signed = `${base64url(JSON.stringify({ alg: "ES256", kid, typ: "JWT" }))}.${base64url(JSON.stringify(payload()))}`;
  const signature = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, privateKey, new TextEncoder().encode(signed));
  const jwk = { ...(await crypto.subtle.exportKey("jwk", publicKey)), kid, alg: "ES256", use: "sig" };
  return { token: `${signed}.${base64url(new Uint8Array(signature))}`, keySet: JSON.stringify({ keys: [jwk] }) };
}

/** A token as the hosted project signs it today. Only Auth can check it, so its signature is never read here. */
function hs256Token(): string {
  return `${base64url(JSON.stringify({ alg: "HS256", typ: "JWT" }))}.${base64url(JSON.stringify(payload()))}.${base64url("signature")}`;
}

/**
 * Auth as the client sees it through the proxy: the key set request answered
 * by the proxy's own rule in hs256, and by Auth's real key set in es256.
 * Returns every request that reached Auth, which the proxy delays and the
 * gateway's log counts.
 */
function pretendAuth(auth: AuthMode, keySet: string) {
  const reachedAuth: string[] = [];
  const fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = new URL(input instanceof Request ? input.url : input);
    const method = init?.method ?? "GET";
    if (answersEmptyKeySet(method, `${url.pathname}${url.search}`, auth)) {
      return new Response(EMPTY_KEY_SET, { status: 200, headers: { "content-type": "application/json" } });
    }

    reachedAuth.push(`${method} ${url.pathname}`);
    if (url.pathname === JWKS_PATH) {
      return new Response(keySet, { status: 200, headers: { "content-type": "application/json" } });
    }
    if (url.pathname === "/auth/v1/user") {
      return new Response(JSON.stringify({ id: USER_ID, aud: "authenticated", factors: [] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    return new Response("{}", { status: 404 });
  };
  return { fetch, reachedAuth };
}

/** A new storage key per client, since supabase-js caches key sets per key for the whole process. */
let clients = 0;
function authClient(fetch: typeof globalThis.fetch) {
  clients += 1;
  return createClient(BASE, "sb_publishable_test", {
    auth: { persistSession: false, autoRefreshToken: false, storageKey: `bench-auth-check-${clients}` },
    global: { fetch },
  }).auth;
}

describe("token checks under --auth", () => {
  it("es256: the sandbox's own check, which reaches Auth only for the key set, once", async () => {
    const { token, keySet } = await es256Token("es256-key");
    const { fetch, reachedAuth } = pretendAuth("es256", keySet);
    const auth = authClient(fetch);

    for (let check = 0; check < 3; check += 1) {
      const { data, error } = await auth.getClaims(token);
      expect(error).toBeNull();
      expect(data?.claims.sub).toBe(USER_ID);
    }
    expect(reachedAuth).toEqual([`GET ${JWKS_PATH}`]);
  });

  it("hs256: the same ES256 token costs one Auth call per check, exactly as an HS256 token does", async () => {
    const { token, keySet } = await es256Token("hs256-mode-key");
    const emulated = pretendAuth("hs256", keySet);
    const emulatedAuth = authClient(emulated.fetch);
    const hosted = pretendAuth("es256", keySet);
    const hostedAuth = authClient(hosted.fetch);

    for (let check = 0; check < 3; check += 1) {
      const fromEmulated = await emulatedAuth.getClaims(token);
      expect(fromEmulated.error).toBeNull();
      expect(fromEmulated.data?.claims.aal).toBe("aal2");

      const fromHosted = await hostedAuth.getClaims(hs256Token());
      expect(fromHosted.error).toBeNull();
      expect(fromHosted.data?.claims.aal).toBe("aal2");
    }

    const perCheck = ["GET /auth/v1/user", "GET /auth/v1/user", "GET /auth/v1/user"];
    expect(emulated.reachedAuth).toEqual(perCheck);
    expect(hosted.reachedAuth).toEqual(perCheck);
  });

  it("hs256: a check Auth refuses is refused, so a signed-out session still reads as signed out", async () => {
    const { token } = await es256Token("refused-key");
    const auth = authClient(async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : input);
      if (answersEmptyKeySet(init?.method ?? "GET", url.pathname, "hs256")) {
        return new Response(EMPTY_KEY_SET, { status: 200, headers: { "content-type": "application/json" } });
      }
      return new Response(JSON.stringify({ code: 403, error_code: "session_not_found", msg: "Session not found" }), {
        status: 403,
        headers: { "content-type": "application/json" },
      });
    });

    const { data, error } = await auth.getClaims(token);
    expect(data).toBeNull();
    expect(error).not.toBeNull();
  });
});

describe("answersEmptyKeySet", () => {
  it("answers only a key set request, and only in hs256", () => {
    expect(answersEmptyKeySet("GET", JWKS_PATH, "hs256")).toBe(true);
    expect(answersEmptyKeySet("GET", `${JWKS_PATH}?x=1`, "hs256")).toBe(true);
    expect(answersEmptyKeySet("GET", JWKS_PATH, "es256")).toBe(false);
    expect(answersEmptyKeySet("POST", JWKS_PATH, "hs256")).toBe(false);
    expect(answersEmptyKeySet("GET", "/auth/v1/user", "hs256")).toBe(false);
    expect(answersEmptyKeySet("GET", "/rest/v1/accounts", "hs256")).toBe(false);
  });
});

describe("the latency proxy in hs256", () => {
  let stop: (() => Promise<void>) | null = null;
  afterEach(async () => {
    await stop?.();
    stop = null;
  });

  it("answers the key set itself, without its delay, and forwards nothing", async () => {
    const delay = 400;
    const { server, forwardedCount, keySetsAnsweredCount } = startLatencyProxy(0, delay, "hs256");
    stop = () =>
      new Promise((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      });
    await new Promise<void>((resolve) => server.once("listening", () => resolve()));
    const { port } = server.address() as AddressInfo;

    const started = performance.now();
    const response = await fetch(`${proxyUrl(port)}${JWKS_PATH}`);
    const elapsed = performance.now() - started;

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ keys: [] });
    expect(elapsed).toBeLessThan(delay / 2);
    expect(forwardedCount()).toBe(0);
    expect(keySetsAnsweredCount()).toBe(1);
  });
});
