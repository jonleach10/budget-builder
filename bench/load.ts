/**
 * Whether the machine is quiet enough to start a run. The Next server, WebKit
 * and the Supabase VM share this Mac, so a run started while something else is
 * busy measures that instead, and a 10-minute run is wasted. Runs that were
 * worth keeping started at a 1-minute load average of 1.6 to 4.3 on a 10-core
 * Mac; a noisy one started at 24.
 */

/** Of the cores, the share of 1-minute load above which a run doesn't start, by default. */
export const DEFAULT_LOAD_SHARE = 0.6;

export type LoadVerdict = { busy: boolean; limit: number; message: string };

export function loadLimit(cores: number, maxLoad: number | null): number {
  return maxLoad ?? Math.max(1, Math.round(cores * DEFAULT_LOAD_SHARE * 10) / 10);
}

export function loadVerdict(loadOneMinute: number, cores: number, maxLoad: number | null): LoadVerdict {
  const limit = loadLimit(cores, maxLoad);
  const load = loadOneMinute.toFixed(2);
  if (loadOneMinute <= limit) {
    return { busy: false, limit, message: `1-minute load average ${load}, at or under ${limit}.` };
  }
  return {
    busy: true,
    limit,
    message:
      `The 1-minute load average is ${load}, above ${limit} for ${cores} cores, so the timings would measure whatever else is running. ` +
      "Wait for it to settle (uptime shows it), or add --allow-busy to run anyway, or --max-load <n> to set the limit.",
  };
}
