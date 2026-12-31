import { convertAtRates } from "@/features/fx/convertMoney";
import { addDays } from "@/features/fx/dates";
import { sumMinor, type Money } from "@/lib/money";
import type { CountableRow, ReimbursementLink } from "./countedAmounts";
import { ReimbursementError } from "./errors";

type PostedRow = CountableRow & { postedOn: string };

/** How long before a reimbursement a suggested payment can have posted. */
const SUGGESTED_DAYS = 90;

/** The first day a suggested payment can have posted. */
export function firstSuggestedDay(reimbursedOn: string): string {
  return addDays(reimbursedOn, -SUGGESTED_DAYS);
}

/** Whether money back can come off the row, as `set_reimbursement` decides it. */
export function canBePaidBack({
  type,
  hidden,
}: Pick<CountableRow, "type" | "hidden">): boolean {
  return type === "spending" && !hidden;
}

/**
 * What's left of a payment to pay back, zero or more, in its currency.
 *
 * Not the same links as the counted amount: a hidden reimbursement still holds
 * its part, so unhiding it can't take the payment below zero. The one being
 * edited holds nothing, because saving replaces its links.
 */
export function roomLeft(
  payment: CountableRow,
  links: readonly ReimbursementLink[],
  exceptReimbursementId: string,
): Money {
  const { minor, currency } = payment.amount;
  if (minor >= 0) return { minor: 0, currency };

  const held = links
    .filter(
      (link) =>
        link.paymentId === payment.id &&
        link.reimbursementId !== exceptReimbursementId &&
        link.reimbursement.type === "reimbursement",
    )
    .map(({ countedMinor }) => countedMinor);
  const left = -sumMinor([minor, ...held]);

  if (left < 0) throw new ReimbursementError("payment-overfilled");
  // Minus zero would not equal zero.
  return { minor: left === 0 ? 0 : left, currency };
}

/** The ways to order suggestions, the first that differs deciding. */
type Suggestion<Row> = {
  row: Row;
  sameCurrency: boolean;
  exact: boolean;
};

function bestFirst<Row extends PostedRow>(
  a: Suggestion<Row>,
  b: Suggestion<Row>,
): number {
  if (a.sameCurrency !== b.sameCurrency) return a.sameCurrency ? -1 : 1;
  if (a.exact !== b.exact) return a.exact ? -1 : 1;
  if (a.row.postedOn !== b.row.postedOn) {
    return a.row.postedOn > b.row.postedOn ? -1 : 1;
  }
  return a.row.id < b.row.id ? -1 : a.row.id > b.row.id ? 1 : 0;
}

/**
 * The payments a reimbursement may be for, best first: the same currency, then
 * one it pays back exactly, then the newest. Nothing is linked here.
 */
export function suggestPayments<Row extends PostedRow>(
  reimbursement: PostedRow,
  candidates: readonly Row[],
  links: readonly ReimbursementLink[],
): Row[] {
  const { amount, baseRate, postedOn } = reimbursement;
  const earliest = firstSuggestedDay(postedOn);

  return candidates
    .filter(
      (row) =>
        canBePaidBack(row) &&
        row.postedOn >= earliest &&
        row.postedOn <= postedOn,
    )
    .flatMap((row): Suggestion<Row>[] => {
      const room = roomLeft(row, links, reimbursement.id);
      if (room.minor === 0) return [];

      const toFill = convertAtRates(room, row.baseRate, baseRate, amount.currency);
      return [
        {
          row,
          sameCurrency: row.amount.currency === amount.currency,
          exact: toFill.minor === amount.minor,
        },
      ];
    })
    .sort(bestFirst)
    .map(({ row }) => row);
}
