import { formatMoney, type Money } from "@/lib/money";
import type { RecurringSeries } from "./detectRecurring";

/** What the Recurring page says. A figure that's a guess has "about" before it. */

export const NOT_IN_TOTAL = "Not in the total";
export const AMOUNT_VARIES = "Amount varies";
export const NOT_IMPORTED = "Not imported yet";

export const EURO_CHARGES = "Euro charges are added in USD at the rate saved with each charge.";

export function chargesText(count: number): string {
  return `${count.toLocaleString("en-US")} recurring ${count === 1 ? "charge" : "charges"}`;
}

export function yearlyText(cost: Money, isGuess: boolean): string {
  return `${isGuess ? "about " : ""}${formatMoney(cost)}`;
}

/** One sentence for a count, or none for a count of zero. */
function sentence(count: number, one: string, many: string): string[] {
  if (count === 0) return [];
  return [`${count.toLocaleString("en-US")} ${count === 1 ? one : many}`];
}

/** Why the total is an estimate, and what it leaves out. */
export function totalNotes({
  varying,
  noType,
  outOfDate,
  stopped,
}: {
  varying: number;
  noType: number;
  outOfDate: number;
  stopped: number;
}): string[] {
  return [
    ...sentence(
      varying,
      "amount varies, so the total is an estimate.",
      "amounts vary, so the total is an estimate.",
    ),
    ...sentence(
      noType,
      "charge has no type yet, so it isn't counted.",
      "charges have no type yet, so they aren't counted.",
    ),
    ...sentence(
      outOfDate,
      "charge is past its date, and its account's rows don't go far enough to tell, so it isn't counted.",
      "charges are past their dates, and their accounts' rows don't go far enough to tell, so they aren't counted.",
    ),
    ...sentence(stopped, "stopped charge isn't counted.", "stopped charges aren't counted."),
  ];
}

/** Such as "Price went from $11.99 to $13.99, up $2.00". */
export function priceText({ from, to }: NonNullable<RecurringSeries["priceChange"]>): string {
  const change = formatMoney({ ...to, minor: Math.abs(to.minor - from.minor) });
  const direction = to.minor > from.minor ? "up" : "down";
  return `Price went from ${formatMoney(from)} to ${formatMoney(to)}, ${direction} ${change}`;
}
