import {
  captureRequestError,
  init,
  makeNodeTransport,
  onUncaughtExceptionIntegration,
  onUnhandledRejectionIntegration,
} from "@sentry/nextjs";
import { reportOptions } from "./options";
import { routeOfPage } from "./routes";

/** Reports a crash Next passes on, if reports have been started. */
export const reportRequestError = captureRequestError;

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
    ...reportOptions(key, makeTransport, (event) => routeOfPage(event.contexts?.nextjs?.router_path)),
    integrations: [
      onUncaughtExceptionIntegration(),
      // Next already logs these, and the SDK's log would repeat it.
      onUnhandledRejectionIntegration({ mode: "none" }),
    ],
    includeServerName: false,
    enableOpenTelemetrySetup: false,
    enableRuntimeChannelInjection: false,
    // Off by name, because a setting on the server could turn it on.
    spotlight: false,
  });
}
