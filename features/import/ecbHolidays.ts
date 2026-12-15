import { addDays } from "@/features/fx/dates";

/**
 * The ECB publishes no reference rate on TARGET closing days, so asking the
 * rate service for one only ever comes back empty. These have been the closing
 * days since 2002. Before that the list differed, so an older date is never
 * treated as a holiday, and a missing rate on it is still fetched.
 */
const FIRST_YEAR = 2002;

const FIXED_DAYS = ["01-01", "05-01", "12-25", "12-26"];

/** Easter Sunday in the Gregorian calendar, as YYYY-MM-DD (Meeus's method). */
export function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** True on a day the ECB publishes no rate though it's a weekday. Dates are YYYY-MM-DD. */
export function isEcbHoliday(date: string): boolean {
  const year = Number(date.slice(0, 4));
  if (year < FIRST_YEAR) return false;
  if (FIXED_DAYS.includes(date.slice(5))) return true;

  const easter = easterSunday(year);
  return date === addDays(easter, -2) || date === addDays(easter, 1);
}
