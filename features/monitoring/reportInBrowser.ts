import { reporterTo, type Reporter } from "./reporter";

/**
 * The real reporter for code that runs in the browser. It hands the failure to
 * the browser as if nothing had caught it, and the reports started in browser.ts
 * pick it up and scrub it. It imports no Sentry code, so a page that uses it
 * loads no more of it. Without a key it does nothing.
 */
export const reportInBrowser: Reporter = reporterTo((failure) => {
  if (process.env.NEXT_PUBLIC_SENTRY_DSN) globalThis.reportError(failure);
});
