import { reporterTo, type Reporter } from "../reporter";

/** A reporter that keeps what it would have sent. It follows the real table. */
export function fakeReporter() {
  const reported: unknown[] = [];
  return { reported, report: reporterTo((failure) => reported.push(failure)) };
}

/** For a test that isn't about reports. */
export const ignoreReports: Reporter = () => {};
