import { useEffect } from "react";
import { reportCrash } from "./reportInBrowser";

/** What Next gives an error page. A page may never show the error itself. */
export type ErrorPageProps = { error: unknown; retry: () => void };

/** Reports the crash an error page is showing: once for each crash, not each time the page draws. */
export function useCrashReport(error: unknown): void {
  useEffect(() => reportCrash(error), [error]);
}
