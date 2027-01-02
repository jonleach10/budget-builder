import { monthName, shortDate } from "./months";

export type BudgetAction = "save" | "copy";

/** The totals the rows are kept out of: a budget's, or a page's own. */
export type ReviewTotals = "the budget totals" | "these totals";

export function reviewText(
  count: number,
  totals: ReviewTotals = "the budget totals",
): string {
  if (count === 0) return "No rows need review.";
  if (count === 1) return `1 row needs review and isn't in ${totals}.`;
  return `${count.toLocaleString("en-US")} rows need review and aren't in ${totals}.`;
}

/** The review text links to the inbox while there's something in it. */
export function reviewHref(count: number): string | null {
  return count === 0 ? null : "/review";
}

export function saveButtonText(running: BudgetAction | null): string {
  return running === "save" ? "Saving..." : "Save Budget";
}

export function copyButtonText(
  running: BudgetAction | null,
  monthLabel: string,
): string {
  return running === "copy" ? "Copying..." : `Copy ${monthLabel}`;
}

export function noRateMessage(month: string): string {
  return `Combined figures need a saved EUR rate for ${monthName(month)}. Rates are saved during import, so import a statement, then try again.`;
}

export function currencyNote(currency: string): string {
  return `Amounts are in ${currency}.`;
}

export function firstOfMonth(month: string): string {
  return shortDate(`${month}-01`);
}

/** For an amount typed on Budget before its category was deleted elsewhere. */
export function deletedCategoryText(name: string, typed: string): string {
  return `${name} was deleted, so the amount typed for it (${typed.trim()}) isn't saved.`;
}

/** For an amount typed on an earlier look at Budget, with another one saved since. */
export function newerAmountText(name: string, typed: string): string {
  return `${name} has a newer saved amount, so the one typed for it (${typed.trim()}) isn't saved.`;
}

/** For amounts typed on an earlier look at Budget, back in their fields. */
export function waitingText(count: number): string {
  return count === 1
    ? "1 amount typed here earlier isn't saved yet."
    : `${count.toLocaleString("en-US")} amounts typed here earlier aren't saved yet.`;
}
