import { createServer, request as httpRequest, Agent, type IncomingMessage } from "node:http";
import { assertLocalSupabase } from "../sandbox/guard.ts";

/**
 * A delay in front of the local Supabase, so the benchmark can show what each
 * round trip costs when Supabase is hosted. Each request waits `delay` ms before
 * it goes on, and each response waits `delay` ms before it comes back, so a
 * round trip gains twice the delay. It listens on loopback only and forwards
 * only to the sandbox's own API port, which the sandbox guard checks.
 *
 * With `--auth hs256` it also makes every token check ask Auth, as the hosted
 * project's legacy HS256 secret does. The sandbox signs ES256, so supabase-js's
 * getClaims() checks a token against the key set at
 * /auth/v1/.well-known/jwks.json, locally, with no Auth call. Given an empty key
 * set, getClaims() takes the path it takes for an HS256 token: it calls
 * GET /auth/v1/user, which goes through this proxy's delay like any other call.
 * The proxy answers the key set itself, at once, because an HS256 project never
 * asks for it. Nothing in the app or the stack's Auth settings changes.
 *
 * node bench/latencyProxy.ts --port 54330 --delay 40 [--auth hs256]
 */

export const PROXY_HOST = "127.0.0.1";
export const UPSTREAM = "http://127.0.0.1:54321";
export const JWKS_PATH = "/auth/v1/.well-known/jwks.json";
export const EMPTY_KEY_SET = JSON.stringify({ keys: [] });

/** How the app's token checks reach Auth: as hosted (hs256) or as the sandbox signs (es256). */
export const AUTH_MODES = ["hs256", "es256"] as const;
export type AuthMode = (typeof AUTH_MODES)[number];

export function proxyUrl(port: number): string {
  return `http://${PROXY_HOST}:${port}`;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Whether the proxy answers a request itself, with an empty key set, instead of forwarding it. */
export function answersEmptyKeySet(method: string | undefined, url: string | undefined, auth: AuthMode): boolean {
  if (auth !== "hs256" || (method !== "GET" && method !== "HEAD")) return false;
  return (url ?? "").split("?")[0] === JWKS_PATH;
}

export function startLatencyProxy(port: number, delay: number, auth: AuthMode = "es256") {
  assertLocalSupabase(UPSTREAM);
  const upstream = new URL(UPSTREAM);
  const agent = new Agent({ keepAlive: true });

  let forwarded = 0;
  let keySetsAnswered = 0;
  const server = createServer(async (incoming, outgoing) => {
    if (answersEmptyKeySet(incoming.method, incoming.url, auth)) {
      keySetsAnswered += 1;
      incoming.resume();
      outgoing.writeHead(200, {
        "content-type": "application/json",
        "access-control-allow-origin": "*",
        "cache-control": "no-store",
      });
      outgoing.end(EMPTY_KEY_SET);
      return;
    }

    forwarded += 1;
    incoming.pause();
    await wait(delay);

    const forward = httpRequest(
      {
        host: upstream.hostname,
        port: upstream.port,
        method: incoming.method,
        path: incoming.url,
        headers: { ...incoming.headers, host: upstream.host },
        agent,
      },
      async (response: IncomingMessage) => {
        response.pause();
        await wait(delay);
        outgoing.writeHead(response.statusCode ?? 502, response.headers);
        response.pipe(outgoing);
        response.resume();
      },
    );
    forward.on("error", () => {
      if (!outgoing.headersSent) outgoing.writeHead(502);
      outgoing.end();
    });
    incoming.pipe(forward);
    incoming.resume();
  });

  // Loopback only: nothing off this machine can reach the sandbox through it.
  server.listen(port, PROXY_HOST);
  return { server, forwardedCount: () => forwarded, keySetsAnsweredCount: () => keySetsAnswered };
}

function main(): void {
  const args = process.argv.slice(2);
  const valueOf = (flag: string) => {
    const index = args.indexOf(flag);
    return index === -1 ? undefined : args[index + 1];
  };
  const port = Number(valueOf("--port"));
  const delay = Number(valueOf("--delay"));
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    throw new Error("Give --port a port from 1024 to 65535.");
  }
  if (!Number.isFinite(delay) || delay < 0) throw new Error("Give --delay a number of 0 or more.");
  const auth = valueOf("--auth") ?? "es256";
  if (!(AUTH_MODES as readonly string[]).includes(auth)) {
    throw new Error(`Give --auth one of: ${AUTH_MODES.join(", ")}.`);
  }

  const { server, forwardedCount, keySetsAnsweredCount } = startLatencyProxy(port, delay, auth as AuthMode);
  server.on("listening", () =>
    console.log(`Latency proxy on ${proxyUrl(port)}, ${delay} ms each way, to ${UPSTREAM}, token checks as ${auth}.`),
  );
  const stop = () => {
    console.log(`Forwarded ${forwardedCount()} requests, and answered ${keySetsAnsweredCount()} key set requests itself.`);
    server.closeAllConnections();
    server.close(() => process.exit(0));
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
}

if (process.argv[1]?.endsWith("latencyProxy.ts")) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
