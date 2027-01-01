import { addDays, isIsoDate } from "./dates";

export type RatesByDate = Readonly<Record<string, string>>;

// Long enough to cover a weekend joined to bank holidays.
const LOOKBACK_DAYS = 7;

/** Returns the rate for a date, or the latest earlier rate within 7 days. */
export function findRate(rates: RatesByDate, date: string): string | undefined {
  if (!isIsoDate(date)) return undefined;

  for (let daysBack = 0; daysBack <= LOOKBACK_DAYS; daysBack += 1) {
    const rate = rates[addDays(date, -daysBack)];
    if (rate !== undefined) return rate;
  }
  return undefined;
}

/**
 * The newest of these rates on or before a date, however old. For a balance,
 * which holds until the next row, and can be from long after the last import.
 */
export function newestRate(rates: RatesByDate, date: string): string | undefined {
  const dates = Object.keys(rates).filter((saved) => saved <= date);
  return dates.length === 0 ? undefined : rates[dates.sort()[dates.length - 1]];
}
