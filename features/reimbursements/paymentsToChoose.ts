import { shortDateAsOf } from "@/features/budget/months";
import type { AccountRow } from "@/features/budget/rows";
import { rowTitle } from "@/features/transactions/rowTitle";
import { formatMoney } from "@/lib/money";
import {
  choiceFrom,
  type PaymentsToChoose,
  type PaymentToChoose,
} from "./choosePayments";
import type { CountableRow, ReimbursementLink } from "./countedAmounts";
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
};

type Source = {
  reimbursement: NamedPostedRow;
  /** Every row that may be a payment. Those that can't be are left out here. */
  candidates: readonly NamedPostedRow[];
  /** Every link, because other reimbursements hold parts of these payments. */
  links: readonly ReimbursementLink[];
  /** The accounts that are shown. */
  accounts: readonly AccountRow[];
};

function newestFirst(a: NamedPostedRow, b: NamedPostedRow): number {
  return b.postedOn.localeCompare(a.postedOn) || a.id.localeCompare(b.id);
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
}: Source): PaymentsToChoose {
  const names = new Map(accounts.map(({ id, name }) => [id, name]));
  const isShown = ({ accountId }: NamedPostedRow) => names.has(accountId);
  const stored = links.filter(({ reimbursementId }) => reimbursementId === reimbursement.id);
  const linked = new Set(stored.map(({ paymentId }) => paymentId));

  const open = candidates.filter(
    (row) =>
      canBePaidBack(row) &&
      (isShown(row) || linked.has(row.id)) &&
      roomLeft(row, links, reimbursement.id).minor > 0,
  );
  const suggested = suggestPayments(reimbursement, open.filter(isShown), links);
  const isSuggested = new Set(suggested.map(({ id }) => id));
  const others = open.filter(({ id }) => !isSuggested.has(id)).sort(newestFirst);

  const month = reimbursement.postedOn.slice(0, 7);
  const firstDay = firstSuggestedDay(reimbursement.postedOn);
  const detailOf = (row: NamedPostedRow) =>
    `${shortDateAsOf(row.postedOn, month)} · ${names.get(row.accountId) ?? ""}`;

  function toChoose(row: NamedPostedRow): PaymentToChoose {
    const { amount, base, baseRate } = row;
    const foreign = amount.currency !== base.currency;
    const converts = amount.currency !== reimbursement.amount.currency;
    return {
      id: row.id,
      postedOn: row.postedOn,
      shown: isShown(row)
        ? {
            ...rowTitle(row),
            detail: `${detailOf(row)}${foreign && converts ? ` · rate ${baseRate}` : ""}`,
            amount: formatMoney(base),
            original: foreign ? formatMoney(amount) : null,
          }
        : null,
      total: { ...amount, minor: Math.abs(amount.minor) },
      room: roomLeft(row, links, reimbursement.id),
      rate: baseRate,
      old: row.postedOn < firstDay,
    };
  }

  const data = {
    reimbursement: {
      ...rowTitle(reimbursement),
      detail: detailOf(reimbursement),
      amount: reimbursement.amount,
      rate: reimbursement.baseRate,
    },
    payments: [...suggested, ...others].map(toChoose),
    suggested: suggested.length,
  };
  return { ...data, start: choiceFrom(data, stored) };
}
