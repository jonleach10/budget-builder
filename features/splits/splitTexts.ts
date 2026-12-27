import { shortDateAsOf } from "@/features/budget/months";
import { formatMoney, type Money } from "@/lib/money";
import type { Bill, SuggestedPart } from "./pastBills";
import type { DraftPart, SplitForm } from "./splitForm";

const DATES_SHOWN = 2;

/** Such as "Nov 14 and Oct 15", with the year when it isn't the bill's. */
function datesText(dates: readonly string[], { postedOn }: Bill): string {
  return dates
    .slice(0, DATES_SHOWN)
    .map((date) => shortDateAsOf(date, postedOn.slice(0, 7)))
    .join(" and ");
}

export function suggestedText(seenOn: readonly string[], bill: Bill): string {
  const bills = seenOn.length === 1 ? "bill" : "bills";
  return `Suggested: on the ${datesText(seenOn, bill)} ${bills}`;
}

/** An amount with no sign, because the whole form is about one charge. */
export function sizeText({ minor, currency }: Money): string {
  return formatMoney({ minor: Math.abs(minor), currency });
}

const NO_NAME = "a part with no label";

/** A part of an earlier bill that the owner can add, such as one seen only once. */
export function offeredText(part: SuggestedPart, seenOn: readonly string[], bill: Bill): string {
  const often = seenOn.length === 1 ? "Seen once" : "Seen before";
  return `${often}: ${part.name ?? NO_NAME}, ${sizeText(part.amount)} on ${datesText(seenOn, bill)}`;
}

export function addOfferedLabel({ name, amount }: SuggestedPart): string {
  return `Add ${name ?? NO_NAME}, ${sizeText(amount)}`;
}

/** What names a part for a screen reader, such as "part 2, Paper Notes". */
export function partTitle({ name }: DraftPart, index: number): string {
  const label = name.trim();
  return `part ${index + 1}${label === "" ? "" : `, ${label}`}`;
}

/** Points at the suggested part that's exactly the amount over. */
export function overText(part: DraftPart, index: number, over: Money): string {
  const name = part.name.trim() === "" ? `Part ${index + 1}` : part.name.trim();
  return `${name} is ${sizeText(over)}. Remove it if it's no longer on the bill.`;
}

export type BillsState = "loading" | "ready" | "failed";

/** What the form says about the shop's earlier bills. Null when there's nothing to say. */
export function billsText({ isNew, filledIn }: SplitForm, bills: BillsState): string | null {
  if (bills === "failed") {
    return isNew
      ? "Earlier bills can't be loaded, so nothing is suggested. You can still split this row by hand."
      : "Earlier bills can't be loaded, so a label doesn't fill in its category.";
  }
  if (!isNew) return null;
  if (bills === "loading") return "Looking at earlier bills from this shop...";
  if (filledIn === 0) return null;
  return `Filled in ${filledIn === 1 ? "1 part" : `${filledIn} parts`} from earlier bills. Check before you save.`;
}

export function splitSavedNotice(date: string, parts: number, wasSplit: boolean): string {
  return wasSplit
    ? `The split of the row from ${date} was saved.`
    : `The row from ${date} was split into ${parts} parts.`;
}

export function splitRemovedNotice(date: string): string {
  return `The split was removed from the row from ${date}. It needs review again.`;
}

export function removeText(parts: number): string {
  return `This deletes all ${parts} parts, with their labels, categories and trips. The row goes back to the Review Inbox as Spending with no category.`;
}
