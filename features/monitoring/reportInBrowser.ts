import { reporterTo, type Reporter } from "./reporter";

/**
 * Hands a failure to the browser as if nothing had caught it, and the reports
 * started in browser.ts pick it up and scrub it. It needs no Sentry code, so a
 * page that uses it loads no more of it. Without a key it does nothing.
 */
function handToBrowser(failure: unknown): void {
  if (process.env.NEXT_PUBLIC_SENTRY_DSN) globalThis.reportError(failure);
}

/** The real reporter for code that runs in the browser. */
export const reportInBrowser: Reporter = reporterTo(handToBrowser);

/** Next puts a digest on every error that reached the browser from the server. */
function cameFromTheServer(thrown: unknown): boolean {
  return typeof thrown === "object" && thrown !== null && "digest" in thrown;
}

/**
 * Reports what an error page caught, whatever its code, because a crash is never
 * the owner's to put right. The server has already reported its own crashes
 * (instrumentation.ts), so those are left out. Never throws, because the page
 * showing the crash would crash too.
 */
export function reportCrash(thrown: unknown): void {
  try {
    if (!cameFromTheServer(thrown)) handToBrowser(thrown);
  } catch {
    // The owner still sees the error page.
  }
}
