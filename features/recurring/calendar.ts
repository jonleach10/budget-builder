import { addMonths, lastDayOf } from "@/features/budget/months";

/** Dates are YYYY-MM-DD text, worked out in UTC, so a clock change can't move one. */

const DAY_MS = 86_400_000;

export function daysBetween(from: string, to: string): number {
  return (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS;
}

const monthOf = (date: string) => date.slice(0, 7);
const dayOf = (date: string) => Number(date.slice(8));

/** The day in the month, or the month's last day when it's shorter. */
function dayIn(month: string, day: number): string {
  const date = `${month}-${String(day).padStart(2, "0")}`;
  const last = lastDayOf(month);
  return date < last ? date : last;
}

/** The same day of a later month. 29 February becomes 28 February a year on. */
function monthsLater(date: string, months: number): string {
  return dayIn(addMonths(monthOf(date), months), dayOf(date));
}

export function yearAfter(date: string): string {
  return monthsLater(date, 12);
}

/** The middle day of the month among the dates. With an even count, the lower of the two. */
export function medianDay(dates: readonly string[]): number {
  const days = dates.map(dayOf).sort((a, b) => a - b);
  return days[Math.floor((days.length - 1) / 2)];
}

/**
 * The date on the usual day that's after this one and closest to a month on. Closest,
 * not next month's, because a charge can slip over a month's end: with the 30th as the
 * usual day, 2 March is followed by 30 March, not 30 April.
 */
export function nextMonthly(date: string, usualDay: number): string {
  const monthOn = monthsLater(date, 1);
  const distance = (option: string) => Math.abs(daysBetween(monthOn, option));
  return [0, 1, 2]
    .map((months) => dayIn(addMonths(monthOf(date), months), usualDay))
    .filter((option) => option > date)
    .reduce((best, option) => (distance(option) < distance(best) ? option : best));
}
