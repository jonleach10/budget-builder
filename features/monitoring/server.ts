import {
  captureException,
  captureRequestError,
  flush,
  init,
  makeNodeTransport,
  onUncaughtExceptionIntegration,
  onUnhandledRejectionIntegration,
} from "@sentry/nextjs";
import { reportOptions } from "./options";
import { routeOfPage, type Route } from "./routes";
import { currentStacksOnly } from "./stackText";

const SEND_WITHIN_MS = 2000;

/** Reports a crash Next passes on, if reports have been started. */
export const reportRequestError = captureRequestError;

/** Sends a failure the app caught, scrubbed like any other report, and waits for it to go. */
export async function sendFailure(failure: unknown, route: Route): Promise<void> {
  // The same place Next's own reports name their page, so the route is found the same way.
  captureException(failure, { contexts: { nextjs: { router_path: route } } });
  await flush(SEND_WITHIN_MS);
}

/**
 * Starts error reports from the server. Without a key it does nothing, so the
 * SDK never falls back to a setting of its own.
 */
export function startServerReports(
  key: string | undefined,
  makeTransport: typeof makeNodeTransport = makeNodeTransport,
): void {
  if (!key) return;

  init({
    ...reportOptions(key, makeTransport, (event) => ({
      transaction: routeOfPage(event.contexts?.nextjs?.router_path),
    })),
    integrations: [
      onUncaughtExceptionIntegration(),
      // Next already logs these, and the SDK's log would repeat it.
      onUnhandledRejectionIntegration({ mode: "none" }),
      currentStacksOnly,
    ],
    includeServerName: false,
    enableOpenTelemetrySetup: false,
    enableRuntimeChannelInjection: false,
    // Off by name, because a setting on the server could turn it on.
    spotlight: false,
  });
}
