import { createServer, type IncomingHttpHeaders, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";

/**
 * Stands in for Sentry in `sandbox:prod --reports`. It keeps each error report
 * exactly as it arrived, for a flow to read at /reports. It listens on
 * 127.0.0.1 only and passes nothing on, so no report leaves the machine.
 */

const HOST = "127.0.0.1";
/** Fixed, because the build writes the key into the browser's code. */
const PORT = 3101;

export const COLLECTOR_URL = `http://${HOST}:${PORT}`;

/** A made-up key in Sentry's form. Its address is the collector's. */
export const COLLECTOR_KEY = `http://madeupkey@${HOST}:${PORT}/1`;

export type CollectedReport = { path: string; headers: IncomingHttpHeaders; body: string };

export type ReportsCollector = { url: string; close: () => Promise<void> };

async function bodyOf(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString("utf8");
}

export async function startReportsCollector(port: number = PORT): Promise<ReportsCollector> {
  let reports: CollectedReport[] = [];

  const server = createServer((request, response) => {
    void (async () => {
      const path = request.url ?? "/";
      if (path === "/reports" && request.method === "DELETE") {
        reports = [];
        response.writeHead(204).end();
      } else if (path === "/reports") {
        response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(reports));
      } else {
        reports.push({ path, headers: request.headers, body: await bodyOf(request) });
        response.writeHead(200, { "access-control-allow-origin": "*" }).end("{}");
      }
    })().catch(() => response.destroy());
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, HOST, () => resolve());
  });

  return {
    url: `http://${HOST}:${(server.address() as AddressInfo).port}`,
    close: () =>
      new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
        // A keep-alive connection would otherwise hold the close open.
        server.closeAllConnections();
      }),
  };
}
