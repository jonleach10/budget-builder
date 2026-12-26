import type { Instrumentation } from "next";

/** Next calls this once, before the server takes requests. */
export async function register(): Promise<void> {
  // The proxy runs on Node too, so nothing needs the edge build.
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NEXT_PUBLIC_SENTRY_DSN) {
    const { startServerReports } = await import("@/features/monitoring/server");
    startServerReports(process.env.NEXT_PUBLIC_SENTRY_DSN);
  }
}

/** Next calls this for each server error that nothing caught. */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NEXT_PUBLIC_SENTRY_DSN) {
    const { reportRequestError } = await import("@/features/monitoring/server");
    reportRequestError(error, request, context);
  }
};
