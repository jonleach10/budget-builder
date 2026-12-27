import { shortDateAsOf } from "@/features/budget/months";
import { formatMoney } from "@/lib/money";
import type { DayBalance } from "./savingsChanges";
import type { SavingsAccountLine, SavingsEntryLine } from "./savingsLines";

/** What the dialogs and notices for entered balances say. */

/** A balance's day and amount, as every text writes them. */
type BalanceText = { dateText: string; amountText: string };

/** `today` is YYYY-MM-DD. The year is added when it isn't this year's. */
export function balanceText(
  { on, amountMinor }: DayBalance,
  currency: string,
  today: string,
): BalanceText {
  return {
    dateText: shortDateAsOf(on, today),
    amountText: formatMoney({ minor: amountMinor, currency }),
  };
}

export function replacesText({ dateText, amountText }: BalanceText): string {
  return `${dateText} already has a balance of ${amountText}. Saving replaces it.`;
}

export function takenText({ dateText, amountText }: BalanceText): string {
  return `${dateText} already has a balance of ${amountText}. Delete it first, or enter another date.`;
}

export function savedText({ dateText, amountText }: BalanceText): string {
  return `The ${dateText} balance of ${amountText} is saved.`;
}

/** Names the old balance, so one that was changed by mistake can be typed again. */
export function changedText(name: string, old: BalanceText, now: BalanceText): string {
  if (old.dateText === now.dateText && old.amountText === now.amountText) return savedText(now);
  const amount = old.amountText === now.amountText ? "" : ` ${now.amountText}`;
  const day = old.dateText === now.dateText ? "" : ` on ${now.dateText}`;
  return `The ${old.dateText} balance of ${old.amountText} is now${amount}${day}. Month-ends for ${name} are updated.`;
}

export function deletedText({ dateText, amountText }: BalanceText): string {
  return `The ${dateText} balance of ${amountText} was deleted.`;
}

/** The entry nearest to a day, and the newer of two as near. */
function nearestTo(on: string, entries: readonly SavingsEntryLine[]): SavingsEntryLine {
  const daysOff = (entry: SavingsEntryLine) => Math.abs(Date.parse(entry.on) - Date.parse(on));
  return [...entries].sort(
    (a, b) => daysOff(a) - daysOff(b) || (a.on > b.on ? -1 : 1),
  )[0];
}

/** Says which balance goes, and what the month-ends come from then. */
export function deleteText(
  { name, bankGives, entries }: Pick<SavingsAccountLine, "name" | "bankGives" | "entries">,
  { id, on, dateText, amountText }: SavingsEntryLine,
): string {
  const others = entries.filter((entry) => entry.id !== id);
  const gone = `This deletes the balance you entered for ${name} on ${dateText}: ${amountText}.`;
  if (bankGives) {
    const rest = others.length === 0 ? "" : " and your other entries";
    return `${gone} Month-ends then come from the bank${rest}.`;
  }
  return others.length === 0
    ? `${gone} It's the only one, so ${name} has no balance until you enter another.`
    : `${gone} Month-ends then come from your ${nearestTo(on, others).dateText} entry.`;
}
