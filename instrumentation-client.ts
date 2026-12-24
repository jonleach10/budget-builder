import { startBrowserReports } from "@/features/monitoring/browser";

// Next runs this before the app starts, so a crash while it starts is reported.
startBrowserReports(process.env.NEXT_PUBLIC_SENTRY_DSN);
