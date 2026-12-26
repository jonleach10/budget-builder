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

export function leftOverText(amount: string): string {
  return `${amount} left over, counted as income`;
}
