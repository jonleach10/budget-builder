import { dedupeIntegration, globalHandlersIntegration, init, makeFetchTransport } from "@sentry/nextjs";
import { reportOptions } from "./options";
import { routeOfAddress } from "./routes";
import { currentStacksOnly } from "./stackText";

/**
 * Starts error reports from the browser. Without a key it does nothing. `routes` has
 * what was thrown before this started, and the route each was on: another page can be
 * open by now. The app starts it through startWhenLoaded.ts.
 */
export function startBrowserReports(
  key: string | undefined,
  makeTransport: typeof makeFetchTransport = makeFetchTransport,
  routes: ReadonlyMap<unknown, string> = new Map(),
): void {
  if (!key) return;

  init({
    ...reportOptions(
      key,
      makeTransport,
      (_event, thrown) => routes.get(thrown) ?? routeOfAddress(globalThis.location.pathname),
    ),
    integrations: [globalHandlersIntegration(), dedupeIntegration(), currentStacksOnly],
    transportOptions: { fetchOptions: { referrerPolicy: "no-referrer" } },
  });
}
