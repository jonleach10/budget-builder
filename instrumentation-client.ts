import { startBrowserReports } from "@/features/monitoring/browser";
import { keepLastPageChange } from "@/lib/lastPageChange";

// Next runs this before the app starts, so a crash while it starts is reported.
startBrowserReports(process.env.NEXT_PUBLIC_SENTRY_DSN);

/** Next calls this as each page change starts, before it asks for the page. */
export const onRouterTransitionStart = keepLastPageChange(window);
