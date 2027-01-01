import { isIsoDate } from "@/features/fx/dates";
import { MoneyError, parseMoney } from "@/lib/money";
import type { DayBalance } from "./savingsChanges";

/** The most a balance can be, above zero or below: 10,000,000.00, as a budget amount. */
export const MOST_MINOR = 1_000_000_000;

/** An earlier day is a year that's only half typed, such as 0202. */
export const OLDEST_DAY = "2000-01-01";

const BAD_AMOUNT = "Enter an amount such as 9,850.00.";
const TOO_LARGE = "Enter an amount from -10,000,000.00 to 10,000,000.00.";

export type BalanceErrors = { date?: string; amount?: string };

type BalanceCheck =
  | { ok: true; balance: DayBalance }
  | { ok: false; errors: BalanceErrors };

/** The owner's own day, by the clock of the device they're on. */
export function ownersToday(now: Date = new Date()): string {
  const two = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

function dateError(date: string, today: string): string | undefined {
  if (!isIsoDate(date) || date < OLDEST_DAY) return "Enter a date.";
  return date > today ? "That date is after today. Enter today or an earlier date." : undefined;
}

/** Any sign, because an account can be overdrawn. In the US style, as the screen shows amounts, EUR included. */
function readAmount(text: string, currency: string): number | string {
  try {
    const { minor } = parseMoney(text, currency, "us");
    return Math.abs(minor) > MOST_MINOR ? TOO_LARGE : minor;
  } catch (error) {
    if (!(error instanceof MoneyError)) throw error;
    return error.reason === "out-of-range" ? TOO_LARGE : BAD_AMOUNT;
  }
}

/** Reads what was typed for a balance. The server checks the day and the amount again. */
export function checkBalance(
  typed: { date: string; amount: string },
  { currency, today }: { currency: string; today: string },
): BalanceCheck {
  const date = dateError(typed.date, today);
  const amount = readAmount(typed.amount, currency);
  if (date === undefined && typeof amount === "number") {
    return { ok: true, balance: { on: typed.date, amountMinor: amount } };
  }
  return {
    ok: false,
    errors: { date, amount: typeof amount === "string" ? amount : undefined },
  };
}
