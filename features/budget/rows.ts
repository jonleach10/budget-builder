import { needsReview } from "@/features/categorize/needsReview";
import type { TransactionType } from "@/features/categorize/transactionType";
import {
  countRows,
  type ReimbursementLink,
} from "@/features/reimbursements/countedAmounts";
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
};

export type AccountRow = { id: string; name: string; country: Country };

export type CategoryRow = { id: string; name: string; position: number };

export type BudgetAmountRow = {
  month: string;
  country: Country;
  category_id: string;
  amount_minor: number;
};

/** A transaction as the screens use it. Negative means money out. */
export type LedgerRow = {
  id: string;
  postedOn: string;
  country: Country;
  account: string;
  description: string;
  /** The owner's label, as stored. `rowTitle` decides what it shows. */
  note: string | null;
  /** The bank's amount, for showing the row. Totals use `counted`. */
  amount: Money;
  /** The USD amount locked at import, which Combined shows. */
  base: Money;
  /** What the row adds to a total: less what was paid back, or on a reimbursement, what's left over. */
  counted: Money;
  /** The same in USD, which Combined adds up. */
  countedBase: Money;
  type: TransactionType | null;
  category: string | null;
};

/**
 * Each row with the amounts that count, the one place a stored row gets them.
 * Only a linked row's rate is used, and it comes with the link, so the rows are
 * read without theirs.
 */
function countStored(
  rows: readonly TransactionRow[],
  links: readonly ReimbursementLink[],
) {
  const rates = new Map(
    links.flatMap((link): [string, string][] => [
      [link.paymentId, link.payment.baseRate],
      [link.reimbursementId, link.reimbursement.baseRate],
    ]),
  );
  return countRows(
    rows.map((row) => ({
      id: row.id,
      type: row.type,
      hidden: row.hidden,
      amount: { minor: row.amount_minor, currency: row.currency },
      base: { minor: row.base_amount_minor, currency: row.base_currency },
      baseRate: rates.get(row.id) ?? "",
      stored: row,
    })),
    links,
  );
}

/** Leaves hidden rows out here, so they can't reach any figure. */
export function toLedger(
  rows: readonly TransactionRow[],
  accounts: readonly AccountRow[],
  categories: readonly CategoryRow[],
  links: readonly ReimbursementLink[],
): LedgerRow[] {
  const accountsById = new Map(accounts.map((row) => [row.id, row]));
  const namesById = new Map(categories.map((row) => [row.id, row.name]));
  const shown = rows.filter((row) => !row.hidden);

  return countStored(shown, links).map(
    ({ stored, amount, base, counted, countedBase }) => {
      const account = accountsById.get(stored.account_id);
      if (account === undefined) throw new BudgetError("unknown-account");

      return {
        id: stored.id,
        postedOn: stored.posted_on,
        country: account.country,
        account: account.name,
        description: stored.description,
        note: stored.note,
        amount,
        base,
        counted,
        countedBase,
        type: stored.type as TransactionType | null,
        category:
          stored.category_id === null
            ? null
            : (namesById.get(stored.category_id) ?? null),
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
