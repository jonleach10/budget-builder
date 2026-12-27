import { shortDateAsOf } from "@/features/budget/months";
import type { AccountRow } from "@/features/budget/rows";
import { rowTitle } from "@/features/transactions/rowTitle";
import { formatMoney, type Money } from "@/lib/money";
import {
  choiceFrom,
  handBack,
  type PaymentsToChoose,
  type PaymentToChoose,
  type TripPayments,
} from "./choosePayments";
import {
  countedAmount,
  type CountableRow,
  type ReimbursementLink,
} from "./countedAmounts";
import type { ShownAmount } from "./linkTexts";
import {
  canBePaidBack,
  firstSuggestedDay,
  roomLeft,
  suggestPayments,
} from "./suggestPayments";

/** A row Choose Payment can name: the reimbursement, or a payment. */
export type NamedPostedRow = CountableRow & {
  postedOn: string;
  accountId: string;
  description: string;
  note: string | null;
  /** The trip it's in. Left out by a read that offers no trip. */
  tripId?: string | null;
  /** The trips a split row's parts are in. The row itself is in none. */
  partTripIds?: readonly string[];
};

type Source = {
  reimbursement: NamedPostedRow;
  /** Every row that may be a payment. Those that can't be are left out here. */
  candidates: readonly NamedPostedRow[];
  /** Every link, because other reimbursements hold parts of these payments. */
  links: readonly ReimbursementLink[];
  /** The accounts that are shown. */
  accounts: readonly AccountRow[];
  /** Every trip, for choosing all the payments of one. */
  trips?: readonly { id: string; name: string }[];
};

function newestFirst(a: NamedPostedRow, b: NamedPostedRow): number {
  return b.postedOn.localeCompare(a.postedOn) || a.id.localeCompare(b.id);
}

/** A row's dollars locked at import, with a foreign row's own amount under them. */
function amountsOf({ amount, base }: NamedPostedRow): ShownAmount {
  return {
    amount: formatMoney(base),
    original: amount.currency === base.currency ? null : formatMoney(amount),
  };
}

/** The trips with a payment that can be selected, by name. */
function tripsWith(
  trips: NonNullable<Source["trips"]>,
  payments: Record<"shown" | "notShown" | "split", readonly NamedPostedRow[]>,
): TripPayments[] {
  const inTrip = (rows: readonly NamedPostedRow[], id: string) =>
    rows.filter(({ tripId }) => tripId === id);
  return trips
    .map(({ id, name }) => ({
      id,
      name,
      paymentIds: inTrip(payments.shown, id).map((row) => row.id),
      notShown: inTrip(payments.notShown, id).length,
      splits: payments.split.filter(({ partTripIds = [] }) => partTripIds.includes(id)).length,
    }))
    .filter(({ paymentIds }) => paymentIds.length > 0)
    .sort((a, b) => a.name.localeCompare(b.name));
}

function aboveZero(money: Money): Money {
  return { ...money, minor: Math.abs(money.minor) };
}

/**
 * What Choose Payment opens with. A payment on an account that isn't shown is
 * offered only when it's linked already, with no name, so saving keeps its link.
 */
export function paymentsToChoose({
  reimbursement,
  candidates,
  links,
  accounts,
  trips = [],
}: Source): PaymentsToChoose {
  const names = new Map(accounts.map(({ id, name }) => [id, name]));
  const isShown = ({ accountId }: NamedPostedRow) => names.has(accountId);
  const stored = links.filter(({ reimbursementId }) => reimbursementId === reimbursement.id);
  const linked = new Set(stored.map(({ paymentId }) => paymentId));

  const payable = candidates.filter(
    (row) => canBePaidBack(row) && roomLeft(row, links, reimbursement.id).minor > 0,
  );
  const open = payable.filter((row) => isShown(row) || linked.has(row.id));
  const suggested = suggestPayments(reimbursement, open.filter(isShown), links);
  const isSuggested = new Set(suggested.map(({ id }) => id));
  const others = open.filter(({ id }) => !isSuggested.has(id)).sort(newestFirst);

  const month = reimbursement.postedOn.slice(0, 7);
  const firstDay = firstSuggestedDay(reimbursement.postedOn);
  const detailOf = (row: NamedPostedRow) =>
    `${shortDateAsOf(row.postedOn, month)} · ${names.get(row.accountId) ?? ""}`;

  const otherLinks = links.filter(
    ({ reimbursementId }) => reimbursementId !== reimbursement.id,
  );

  function toChoose(row: NamedPostedRow): PaymentToChoose {
    const { amount, base, baseRate } = row;
    const converts =
      amount.currency !== base.currency && amount.currency !== reimbursement.amount.currency;
    return {
      id: row.id,
      postedOn: row.postedOn,
      shown: isShown(row)
        ? {
            ...rowTitle(row),
            detail: `${detailOf(row)}${converts ? ` · rate ${baseRate}` : ""}`,
            ...amountsOf(row),
          }
        : null,
      total: aboveZero(amount),
      room: roomLeft(row, links, reimbursement.id),
      counted: aboveZero(countedAmount(row, otherLinks).amount),
      rate: baseRate,
      old: row.postedOn < firstDay,
    };
  }

  const data = {
    reimbursement: {
      ...rowTitle(reimbursement),
      detail: detailOf(reimbursement),
      shown: amountsOf(reimbursement),
      amount: reimbursement.amount,
      rate: reimbursement.baseRate,
    },
    payments: [...suggested, ...others].map(toChoose),
    suggested: suggested.length,
    trips: tripsWith(trips, {
      shown: open.filter(isShown),
      notShown: payable.filter((row) => !isShown(row) && !linked.has(row.id)),
      split: candidates.filter(({ type, hidden }) => type === "split" && !hidden),
    }),
  };
  const start = choiceFrom(data, stored);
  const fitting = handBack(data, start)?.links.length ?? 0;
  return { ...data, start, unfit: stored.length - fitting };
}
