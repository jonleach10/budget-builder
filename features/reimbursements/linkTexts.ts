import { currencyFor } from "@/features/budget/budget";
import { convertMoney } from "@/features/fx/convertMoney";
import { formatMoney, type Money } from "@/lib/money";

/** What the screens say about a link, the same for a stored one and one being chosen. */

export const PAYMENT_NOT_SHOWN = "Pays back a payment that isn't shown";
export const PART_USED = "Part used";

export type ShownAmount = {
  amount: string;
  /** The bank's own currency under a dollar amount, or null when that's dollars. */
  original: string | null;
};

/** Money at its row's locked rate, in dollars first, as the list shows a row. */
export function inDollars(money: Money, rate: string): ShownAmount {
  const dollars = currencyFor("US");
  return {
    amount: formatMoney(convertMoney(money, rate, dollars)),
    original: money.currency === dollars ? null : formatMoney(money),
  };
}

export function partText({ amount, original }: ShownAmount): string {
  return original === null ? `Part ${amount}` : `Part ${amount} (${original})`;
}

/** A hidden row is in no total, so what's left over of it isn't income. */
export function leftOverText(amount: string, hidden = false): string {
  return hidden ? `${amount} left over` : `${amount} left over, counted as income`;
}

/** Says how many stored links a save removes because their payment no longer fits. */
export function droppedLinksText(count: number): string | null {
  if (count === 0) return null;
  return count === 1
    ? "A payment linked to this row is hidden, paid back in full or no longer Spending. Saving removes that link."
    : `${count} payments linked to this row are hidden, paid back in full or no longer Spending. Saving removes those links.`;
}
