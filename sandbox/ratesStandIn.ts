import { createServer, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { fakeRates } from "./fakeRates.ts";

/**
 * A stand-in for the ECB rates service, for the sandbox's app server. It
 * answers with fakeRates, the same made-up rates the seed uses, so a statement
 * imported by hand gets the seed's rates and no rate request leaves the
 * machine. It listens on 127.0.0.1 only, on a port the system picks.
 */

/** The app's server setting for where rate requests go. */
export const RATES_SETTING = "FX_RATES_URL";

const HOST = "127.0.0.1";
const RATES_PATH = "/v2/providers/ecb/rates";

export type RatesStandIn = {
  /** The address to give the app as FX_RATES_URL. */
  url: string;
  close: () => Promise<void>;
};

function answer(response: ServerResponse, status: number): void {
  response.writeHead(status).end();
}

export async function startRatesStandIn(): Promise<RatesStandIn> {
  const server = createServer((request, response) => {
    const url = new URL(request.url ?? "/", `http://${HOST}`);
    if (url.pathname !== RATES_PATH) return answer(response, 404);
    if (request.method !== "GET") return answer(response, 405);

    void (async () => {
      const rates = await fakeRates(url.href);
      response
        .writeHead(rates.status, { "content-type": "application/json" })
        .end(await rates.text());
    })().catch(() => answer(response, 500));
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, HOST, () => resolve());
  });

  const { port } = server.address() as AddressInfo;
  return {
    url: `http://${HOST}:${port}${RATES_PATH}`,
    close: () =>
      new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
        // A keep-alive connection would otherwise hold the close open.
        server.closeAllConnections();
      }),
  };
}
