import { merchantKey } from "@/features/categorize/pastCategories";
import type { NamedLink } from "@/features/reimbursements/readLinks";
import type { Money } from "@/lib/money";
import type { TransactionLine, TransactionsRow } from "./transactionsScreenData";

/** What a row's Split button and form need to know about it. */
export type SplitFacts = {
  /** The bank's own charge, which the parts have to add up to. */
  charge: { postedOn: string; amount: Money };
  /** The owner split one of the shop's rows before, so the row itself offers it. */
  shopWasSplit?: true;
  /** A reimbursement names it as its payment, hidden or not, and then it can't be split. */
  isPaidBack?: true;
};

export function splitFactsFrom(
  links: readonly NamedLink[],
  splitShops: ReadonlySet<string>,
) {
  // As `set_split` checks it: a link of a row that's something else now is ignored.
  const paidBack = new Set(
    links
      .filter(({ reimbursement }) => reimbursement.type === "reimbursement")
      .map(({ paymentId }) => paymentId),
  );

  return (row: TransactionsRow): SplitFacts => {
    const key = merchantKey(row);
    return {
      charge: { postedOn: row.postedOn, amount: row.amount },
      ...(key !== undefined && splitShops.has(key) ? { shopWasSplit: true as const } : {}),
      ...(paidBack.has(row.id) ? { isPaidBack: true as const } : {}),
    };
  };
}

/**
 * What can be done about splitting a row: split it, change the split it has, or
 * nothing because a reimbursement is linked. Null when it has nothing to do with
 * it, such as income. `set_split` refuses the same rows.
 */
export type Splitting = "new" | "edit" | "paid-back" | null;

export function splittingOf(line: TransactionLine): Splitting {
  const { type, hidden, paired, split, charge, isPaidBack } = line;
  if (hidden || paired) return null;
  // Review reads no parts, and never offers to change a split.
  if (type === "split") return split === undefined ? null : "edit";
  if (type !== null && type !== "spending" && type !== "personal") return null;
  if (isPaidBack) return "paid-back";
  // Two parts need a cent each.
  return Math.abs(charge.amount.minor) < 2 ? null : "new";
}

/** Whether the row itself has the button, and not only its Edit Row. */
export function splitsFromRow(line: TransactionLine): boolean {
  const splitting = splittingOf(line);
  return splitting === "edit" || (splitting === "new" && line.shopWasSplit === true);
}
