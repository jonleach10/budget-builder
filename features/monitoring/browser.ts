import { dedupeIntegration, globalHandlersIntegration, init, makeFetchTransport } from "@sentry/nextjs";
import { reportOptions } from "./options";
import { routeOfAddress } from "./routes";
import { currentStacksOnly } from "./stackText";

/** The route a crash was on, and when, in seconds as a report has it. */
export type CrashPlace = { route: string; at: number };

/**
 * Starts error reports from the browser. Without a key it does nothing. `heldCrash`
 * gives the place of a crash that's told again after it was held, and nothing for one
 * that just happened. The app starts this through startWhenLoaded.ts.
 */
export function startBrowserReports(
  key: string | undefined,
  makeTransport: typeof makeFetchTransport = makeFetchTransport,
  heldCrash: () => CrashPlace | undefined = () => undefined,
): void {
  if (!key) return;

  init({
    ...reportOptions(key, makeTransport, () => {
      const held = heldCrash();
      return held === undefined
        ? { transaction: routeOfAddress(globalThis.location.pathname) }
        : { transaction: held.route, timestamp: held.at };
    }),
    integrations: [globalHandlersIntegration(), dedupeIntegration(), currentStacksOnly],
    transportOptions: { fetchOptions: { referrerPolicy: "no-referrer" } },
  });
}
