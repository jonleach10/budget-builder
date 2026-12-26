import { after } from "next/server";
import { reporterTo, type Reporter } from "./reporter";
import type { Route } from "./routes";

/**
 * The real reporter, for code that runs on the server for one screen. Without a
 * key it does nothing. The reply doesn't wait for it: `after` sends once the
 * reply is out, and keeps the function running until it's sent. The SDK loads
 * only then, so importing this file doesn't start it.
 */
export function reportFrom(route: Route): Reporter {
  return reporterTo((failure) => {
    if (!process.env.NEXT_PUBLIC_SENTRY_DSN) return;
    after(async () => {
      const { sendFailure } = await import("./server");
      await sendFailure(failure, route);
    });
  });
}
