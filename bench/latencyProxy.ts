import { createServer, request as httpRequest, Agent, type IncomingMessage } from "node:http";
import { assertLocalSupabase } from "../sandbox/guard.ts";

/**
 * A delay in front of the local Supabase, so the benchmark can show what each
 * round trip costs when Supabase is hosted. Each request waits `delay` ms before
 * it goes on, and each response waits `delay` ms before it comes back, so a
 * round trip gains twice the delay. It listens on loopback only and forwards
 * only to the sandbox's own API port, which the sandbox guard checks.
 *
 * node bench/latencyProxy.ts --port 54330 --delay 40
 */

export const PROXY_HOST = "127.0.0.1";
export const UPSTREAM = "http://127.0.0.1:54321";

export function proxyUrl(port: number): string {
  return `http://${PROXY_HOST}:${port}`;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function startLatencyProxy(port: number, delay: number) {
  assertLocalSupabase(UPSTREAM);
  const upstream = new URL(UPSTREAM);
  const agent = new Agent({ keepAlive: true });

  let forwarded = 0;
  const server = createServer(async (incoming, outgoing) => {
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
  return { server, forwardedCount: () => forwarded };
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

  const { server, forwardedCount } = startLatencyProxy(port, delay);
  server.on("listening", () =>
    console.log(`Latency proxy on ${proxyUrl(port)}, ${delay} ms each way, to ${UPSTREAM}.`),
  );
  const stop = () => {
    console.log(`Forwarded ${forwardedCount()} requests.`);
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
