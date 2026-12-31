import { convertMoney } from "@/features/fx/convertMoney";
import { countingLinksByRow } from "@/features/reimbursements/countedAmounts";
import type { DatedLink } from "@/features/reimbursements/readLinks";
import { formatMoney } from "@/lib/money";
import { shortDateAsOf } from "./months";
import type { LedgerRow } from "./rows";
import type { ScreenParams } from "./screenParams";
import { countedInView } from "./viewFigures";

/** What a row under a category says when it was paid back. */
export type PaidBack = {
  /** What counts of it, so the rows add up to the category's Spent. */
  counted: string;
  /** Each time money came back, such as "Paid back $100.00 on Nov 3". */
  notes: string[];
};

/** Names no account, so it reads the same when US Only hides the money back's. */
function noteOf(link: DatedLink, { view, month }: ScreenParams): string {
  const { payment, reimbursement, countedMinor } = link;
  const amount = { minor: countedMinor, currency: payment.amount.currency };
  const cameOff =
    view === "combined"
      ? convertMoney(amount, payment.baseRate, payment.base.currency)
      : amount;
  return `Paid back ${formatMoney(cameOff)} on ${shortDateAsOf(reimbursement.postedOn, month)}`;
}

export function paidBackFrom(links: readonly DatedLink[], params: ScreenParams) {
  const linksById = countingLinksByRow(links);

  return (row: LedgerRow): PaidBack | null => {
    const mine = linksById.get(row.id);
    if (mine === undefined) return null;

    const counted = countedInView(row, params.view);
    return {
      counted: formatMoney({ ...counted, minor: Math.abs(counted.minor) }),
      notes: mine
        .toSorted((a, b) => a.reimbursement.postedOn.localeCompare(b.reimbursement.postedOn))
        .map((link) => noteOf(link, params)),
    };
  };
}
