import { currencyFor } from "@/features/budget/budget";
import { shortMonthName } from "@/features/budget/months";
import { formatMoney, formatPlainAmount } from "@/lib/money";

/** What the trip screens say. Every amount on them is in USD. */

export const STILL_IN_BUDGET = "Rows still count in their monthly budgets.";

export function dollars(minor: number): string {
  return formatMoney({ minor, currency: currencyFor("US") });
}

/** As an amount field holds it. */
export function plainDollars(minor: number): string {
  return formatPlainAmount({ minor, currency: currencyFor("US") });
}

function counted(count: number, noun: string): string {
  return `${count.toLocaleString("en-US")} ${noun}${count === 1 ? "" : "s"}`;
}

export function rowsText(count: number): string {
  return counted(count, "row");
}

const yearOf = (month: string) => month.slice(0, 4);
const nameAndYear = (month: string) => `${shortMonthName(month)} ${yearOf(month)}`;

/** Such as "Sep and Oct 2026", or "Nov 2026 to Jan 2027". Oldest month first in, null for none. */
export function monthsText(months: readonly string[]): string | null {
  if (months.length === 0) return null;
  const [first] = months;
  const last = months[months.length - 1];
  if (first === last) return nameAndYear(last);

  const start = yearOf(first) === yearOf(last) ? shortMonthName(first) : nameAndYear(first);
  return `${start} ${months.length === 2 ? "and" : "to"} ${nameAndYear(last)}`;
}

/** Such as "4 rows across Sep and Oct 2026." `transactions` counts the ones that aren't shown too. */
export function tripSubtitle(
  rows: number,
  months: readonly string[],
  transactions: number,
): string {
  const text = monthsText(months);
  if (text === null) return transactions === 0 ? "No rows yet." : "No rows to show.";
  const joins = months.length === 1 ? "in" : months.length === 2 ? "across" : "from";
  return `${rowsText(rows)} ${joins} ${text}.`;
}

/** What's left of a plan, and whether it's gone over. */
export type LeftText = { text: string; over: boolean };

export function leftText(left: number | null): LeftText | null {
  return left === null ? null : { text: dollars(left), over: left < 0 };
}

/** Such as "$216.00 left" or "$234.00 over". */
export function leftWords(left: number): string {
  return left < 0 ? `${dollars(-left)} over` : `${dollars(left)} left`;
}

/** Says how many lines are listed and not counted, or null when all of them count. */
export function notInTotalText({
  rows,
  parts,
}: {
  rows: number;
  parts: number;
}): string | null {
  const lines = rows + parts;
  if (lines === 0) return null;
  const what = [
    ...(rows === 0 ? [] : [rowsText(rows)]),
    ...(parts === 0 ? [] : [counted(parts, "part")]),
  ].join(" and ");
  return `${what} ${lines === 1 ? "isn't" : "aren't"} in the total. Only Spending rows with a category count.`;
}

/** US Only leaves these rows out, and says so. */
export function hiddenAccountsText(rows: number, hasPlan: boolean): string | null {
  if (rows === 0) return null;
  const where = hasPlan ? "in the total or in Left" : "in the total";
  return `${rowsText(rows)} on hidden accounts ${rows === 1 ? "isn't" : "aren't"} ${where}.`;
}

export const HIDDEN_ACCOUNTS_IN_LIST = "Rows on hidden accounts aren't in these totals.";

/** Why the Left column doesn't add up to the trip's Left, or null when it does. */
export function leftNote(unplanned: number): string | null {
  return unplanned === 0
    ? null
    : `Left for the trip is the plan minus everything counted, including ${dollars(unplanned)} with no planned amount.`;
}

function leaves(transactions: number): string {
  return transactions === 1
    ? "1 transaction leaves the trip and stays"
    : `${counted(transactions, "transaction")} leave the trip and stay`;
}

const DELETED = "The trip, its categories and its planned amounts are deleted.";

export function deleteTripText(name: string, transactions: number): string {
  return transactions === 0
    ? `${name} has no transactions. ${DELETED}`
    : `${name}: ${leaves(transactions)} in the budget. ${DELETED}`;
}

/** What deleting a trip category does to its rows and its plan. */
export function deleteTripCategoryText(
  { name, transactions, planned }: { name: string; transactions: number; planned: string | null },
  tripName: string,
): string {
  const rows =
    transactions === 0
      ? `${name} has no transactions.`
      : `${name}: ${counted(transactions, "transaction")} ${transactions === 1 ? "stays" : "stay"} in ${tripName} under No Trip Category.`;
  return planned === null ? rows : `${rows} Its planned amount of ${planned} is deleted.`;
}

/** Shows where the rows would be. Null when some are listed. */
export function noRowsText(
  listed: number,
  transactions: number,
): { title: string; text: string } | null {
  if (listed > 0) return null;
  return transactions === 0
    ? {
        title: "No Transactions in This Trip",
        text: "The transactions in this trip show here.",
      }
    : {
        title: "No Transactions to Show",
        text: "This trip's transactions are hidden, or on accounts that aren't shown.",
      };
}
