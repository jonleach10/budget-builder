import { currencyFor, isMonth } from "@/features/budget/budget";
import { monthOf } from "@/features/budget/compareBudget";
import { BudgetError } from "@/features/budget/errors";
import { convertMoney } from "@/features/fx/convertMoney";
import { sumMinor, type Money } from "@/lib/money";
import { ReimbursementError } from "./errors";

/** What a figure needs from either row of a link. The type is text, as it's stored. */
type LinkedRow = {
  type: string | null;
  hidden: boolean;
  /** The bank's amount. Negative means money out. */
  amount: Money;
  /** The USD amount locked at import. */
  base: Money;
  /** The locked rate to USD, as text. */
  baseRate: string;
};

export type CountableRow = LinkedRow & { id: string };

/** One part of a reimbursement, taken off one payment. */
export type ReimbursementLink = {
  reimbursementId: string;
  paymentId: string;
  /** The part used, in the reimbursement's currency. Above zero. */
  amountMinor: number;
  /** What comes off the payment, in the payment's currency. Above zero. */
  countedMinor: number;
  // Both rows travel with the link, as either can be in another month.
  reimbursement: LinkedRow;
  payment: LinkedRow;
};

/** What `set_reimbursement` stores for one payment. */
export type LinkPart = Pick<
  ReimbursementLink,
  "paymentId" | "amountMinor" | "countedMinor"
>;

/** An amount in the row's own currency, and in USD. */
export type CountedMoney = { amount: Money; base: Money };

/** A link that doesn't count is kept and ignored, so it counts again if both rows fit again. */
export function linkCounts({
  reimbursement,
  payment,
}: ReimbursementLink): boolean {
  return (
    reimbursement.type === "reimbursement" &&
    !reimbursement.hidden &&
    payment.type === "spending" &&
    !payment.hidden
  );
}

/** The links that count, under the ID of each row they join. */
export function countingLinksByRow<Link extends ReimbursementLink>(
  links: readonly Link[],
): ReadonlyMap<string, readonly Link[]> {
  const found = new Map<string, Link[]>();
  for (const link of links.filter(linkCounts)) {
    for (const id of [link.paymentId, link.reimbursementId]) {
      found.set(id, [...(found.get(id) ?? []), link]);
    }
  }
  return found;
}

/**
 * A row's amount with each change added, and its USD amount at the row's own
 * locked rate. With no change the stored USD amount stays, as import rounded it.
 */
function changedBy(
  { amount, base, baseRate }: LinkedRow,
  changes: readonly number[],
): CountedMoney {
  if (changes.length === 0) return { amount, base };

  const changed = {
    minor: sumMinor([amount.minor, ...changes]),
    currency: amount.currency,
  };
  return {
    amount: changed,
    base: convertMoney(changed, baseRate, base.currency),
  };
}

/**
 * A payment's amount less what its reimbursements cover, signed as the bank's.
 * Links to other payments are ignored.
 */
export function countedAmount(
  payment: CountableRow,
  links: readonly ReimbursementLink[],
): CountedMoney {
  const covered = links
    .filter((link) => link.paymentId === payment.id && linkCounts(link))
    .map(({ countedMinor }) => countedMinor);
  const counted = changedBy(payment, covered);

  if (covered.length > 0 && counted.amount.minor > 0) {
    throw new ReimbursementError("payment-overfilled");
  }
  return counted;
}

function countingLinksOf(
  reimbursement: Pick<CountableRow, "id">,
  links: readonly ReimbursementLink[],
): ReimbursementLink[] {
  return links.filter(
    (link) => link.reimbursementId === reimbursement.id && linkCounts(link),
  );
}

/**
 * The part of a reimbursement that no counting link uses. Links on other
 * reimbursements are ignored.
 */
export function leftOver(
  reimbursement: CountableRow,
  links: readonly ReimbursementLink[],
): CountedMoney {
  const used = countingLinksOf(reimbursement, links).map(
    ({ amountMinor }) => -amountMinor,
  );
  const left = changedBy(reimbursement, used);

  if (used.length > 0 && left.amount.minor < 0) {
    throw new ReimbursementError("reimbursement-overused");
  }
  return left;
}

/** One with no payment yet, or none that counts. All of it counts as Income meanwhile. */
export function isWaiting(
  reimbursement: Pick<CountableRow, "id" | "type" | "hidden">,
  links: readonly ReimbursementLink[],
): boolean {
  return (
    reimbursement.type === "reimbursement" &&
    !reimbursement.hidden &&
    countingLinksOf(reimbursement, links).length === 0
  );
}

/** The amounts every total uses, beside the bank's own. */
export type CountedRow<Row extends CountableRow = CountableRow> = Row & {
  /** A payment's counted amount, what's left over on a reimbursement, or the bank's amount. */
  counted: Money;
  countedBase: Money;
};

function countRow(
  row: CountableRow,
  links: readonly ReimbursementLink[],
): CountedMoney {
  if (row.type === "spending") return countedAmount(row, links);
  if (row.type === "reimbursement") return leftOver(row, links);
  return row;
}

/** Links to rows that aren't here still count, as the other row can be in another month. */
export function countRows<Row extends CountableRow>(
  rows: readonly Row[],
  links: readonly ReimbursementLink[],
): CountedRow<Row>[] {
  const linksByRow = new Map<string, ReimbursementLink[]>();
  for (const link of links) {
    for (const id of [link.paymentId, link.reimbursementId]) {
      const linked = linksByRow.get(id);
      if (linked === undefined) linksByRow.set(id, [link]);
      else linked.push(link);
    }
  }

  return rows.map((row) => {
    const { amount, base } = countRow(row, linksByRow.get(row.id) ?? []);
    return { ...row, counted: amount, countedBase: base };
  });
}

/** Amounts in one country's currency, or each row's USD amount, as Combined uses. */
export type IncomeAmounts =
  | { amounts: "own"; currency: string }
  | { amounts: "usd" };

/** What's left over on the month's reimbursements, which counts as Income. */
export function leftOverIncome(
  rows: readonly Pick<
    CountedRow<CountableRow & { postedOn: string }>,
    "type" | "hidden" | "postedOn" | "counted" | "countedBase"
  >[],
  month: string,
  shown: IncomeAmounts,
): Money {
  // A malformed month would match no row and report no income.
  if (!isMonth(month)) throw new BudgetError("invalid-month");

  const currency = shown.amounts === "own" ? shown.currency : currencyFor("US");
  const left = rows
    .filter(
      ({ type, hidden, postedOn }) =>
        type === "reimbursement" && !hidden && monthOf(postedOn) === month,
    )
    .map((row) => (shown.amounts === "own" ? row.counted : row.countedBase));

  if (left.some((money) => money.currency !== currency)) {
    throw new ReimbursementError("currency-mismatch");
  }
  return { minor: sumMinor(left.map(({ minor }) => minor)), currency };
}
