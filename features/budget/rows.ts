import { needsReview } from "@/features/categorize/needsReview";
import type { TransactionType } from "@/features/categorize/transactionType";
import {
  countRows,
  type ReimbursementLink,
} from "@/features/reimbursements/countedAmounts";
import { partsOfRows, type StoredPart } from "@/features/splits/readParts";
import { partsInPlace } from "@/features/splits/splitRows";
import type { Money } from "@/lib/money";
import { createBudget, type Budget, type Country } from "./budget";
import type { BudgetEntry } from "./compareBudget";
import { BudgetError } from "./errors";

/** A row of the transactions table, with only the columns the screens read. */
export type TransactionRow = {
  id: string;
  account_id: string;
  posted_on: string;
  amount_minor: number;
  currency: string;
  description: string;
  /** The owner's label. It changes the text shown, never a figure. */
  note: string | null;
  base_amount_minor: number;
  base_currency: string;
  type: string | null;
  category_id: string | null;
  hidden: boolean;
  /** What a split row was divided into. A split row without them is refused. */
  parts?: readonly StoredPart[];
};

export type AccountRow = { id: string; name: string; country: Country };

export type CategoryRow = { id: string; name: string; position: number };

export type BudgetAmountRow = {
  month: string;
  country: Country;
  category_id: string;
  amount_minor: number;
};

/**
 * A transaction as the screens use it, or one part of a split one. Negative
 * means money out. No row here has the type Split: its parts are in its place.
 */
export type LedgerRow = {
  /** The bank row's, which every part of it shares. */
  id: string;
  /** Only on a part, and its own. */
  partId?: string;
  postedOn: string;
  country: Country;
  account: string;
  description: string;
  /** The owner's label, as stored, or a part's name if it has one. `rowTitle` decides what it shows. */
  note: string | null;
  /** The bank's amount, or a part's, for showing the row. Totals use `counted`. */
  amount: Money;
  /** The USD amount locked at import, or a part's share of it, which Combined shows. */
  base: Money;
  /** What the row adds to a total: less what was paid back, or on a reimbursement, what's left over. */
  counted: Money;
  /** The same in USD, which Combined adds up. */
  countedBase: Money;
  type: TransactionType | null;
  category: string | null;
};

/**
 * Each row with the amounts that count, and a split row's parts in its place:
 * the one place a stored row gets either. Only a linked row's rate is used, and
 * it comes with the link, so the rows are read without theirs.
 */
function countStored(
  rows: readonly TransactionRow[],
  links: readonly ReimbursementLink[],
  categoryOf: (id: string | null) => string | null,
) {
  const rates = new Map(
    links.flatMap((link): [string, string][] => [
      [link.paymentId, link.payment.baseRate],
      [link.reimbursementId, link.reimbursement.baseRate],
    ]),
  );
  const counted = countRows(
    rows.map((row) => ({
      id: row.id,
      type: row.type,
      category: categoryOf(row.category_id),
      hidden: row.hidden,
      amount: { minor: row.amount_minor, currency: row.currency },
      base: { minor: row.base_amount_minor, currency: row.base_currency },
      baseRate: rates.get(row.id) ?? "",
      stored: row,
    })),
    links,
  );
  return partsInPlace(counted, partsOfRows(rows, categoryOf));
}

/** Leaves hidden rows out here, with their parts, so they can't reach any figure. */
export function toLedger(
  rows: readonly TransactionRow[],
  accounts: readonly AccountRow[],
  categories: readonly CategoryRow[],
  links: readonly ReimbursementLink[],
): LedgerRow[] {
  const accountsById = new Map(accounts.map((row) => [row.id, row]));
  const namesById = new Map(categories.map((row) => [row.id, row.name]));
  const shown = rows.filter((row) => !row.hidden);
  const categoryOf = (id: string | null) =>
    id === null ? null : (namesById.get(id) ?? null);

  return countStored(shown, links, categoryOf).map(
    ({ stored, amount, base, counted, countedBase, type, category, partId, partName }) => {
      const account = accountsById.get(stored.account_id);
      if (account === undefined) throw new BudgetError("unknown-account");

      return {
        id: stored.id,
        ...(partId === null ? {} : { partId }),
        postedOn: stored.posted_on,
        country: account.country,
        account: account.name,
        description: stored.description,
        note: partName ?? stored.note,
        amount,
        base,
        counted,
        countedBase,
        type: type as TransactionType | null,
        category,
      };
    },
  );
}

/**
 * A row that needs review goes in with no category, so compareBudget counts it.
 * The ledger has no hidden rows, because toLedger left them out.
 */
export function toBudgetEntries(
  ledger: readonly LedgerRow[],
  country: Country,
): BudgetEntry[] {
  return ledger.flatMap((row) => {
    if (row.country !== country) return [];

    const review = needsReview({ ...row, hidden: false });
    if (!review && row.type !== "spending") return [];

    return [
      {
        postedOn: row.postedOn,
        category: review ? null : row.category,
        amount: row.counted,
      },
    ];
  });
}

export function toBudget(
  rows: readonly BudgetAmountRow[],
  month: string,
  country: Country,
  categories: readonly CategoryRow[],
): Budget {
  const namesById = new Map(categories.map((row) => [row.id, row.name]));
  const amounts = rows.flatMap((row) => {
    const name = namesById.get(row.category_id);
    return row.month === month && row.country === country && name !== undefined
      ? [[name, row.amount_minor] as const]
      : [];
  });

  return createBudget(month, country, Object.fromEntries(amounts));
}
