import { dedupeIntegration, globalHandlersIntegration, init, makeFetchTransport } from "@sentry/nextjs";
import { reportOptions } from "./options";
import { routeOfAddress } from "./routes";
import { currentStacksOnly } from "./stackText";

/** Starts error reports from the browser. Without a key it does nothing. */
export function startBrowserReports(
  key: string | undefined,
  makeTransport: typeof makeFetchTransport = makeFetchTransport,
): void {
  if (!key) return;

  init({
    ...reportOptions(key, makeTransport, () => routeOfAddress(globalThis.location.pathname)),
    integrations: [globalHandlersIntegration(), dedupeIntegration(), currentStacksOnly],
    transportOptions: { fetchOptions: { referrerPolicy: "no-referrer" } },
  });
}
