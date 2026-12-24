import { reporterTo, type Reporter } from "../reporter";
import type { Route } from "../routes";

/**
 * Stands in for report.ts in a test, and keeps what each screen would have sent.
 * It follows the real table. To use it:
 * vi.mock("@/features/monitoring/report", () => import("@/features/monitoring/__fixtures__/reportsByRoute"));
 */
export const reports: { route: Route; failure: unknown }[] = [];

export function reportFrom(route: Route): Reporter {
  return reporterTo((failure) => reports.push({ route, failure }));
}

/** What was reported since the last call, and for which screens. */
export function takeReports(): { routes: Route[]; reported: unknown[] } {
  const taken = reports.splice(0);
  return {
    routes: [...new Set(taken.map(({ route }) => route))],
    reported: taken.map(({ failure }) => failure),
  };
}
