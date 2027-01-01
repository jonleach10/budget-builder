import { BudgetError } from "@/features/budget/errors";
import { shortDate } from "@/features/budget/months";
import type { AccountRow, CategoryRow } from "@/features/budget/rows";
import { needsReview } from "@/features/categorize/needsReview";
import type { TransactionType } from "@/features/categorize/transactionType";
import type { StoredTransaction } from "@/features/import/storedTransactions";
import { TYPE_LABELS } from "@/features/rules/rules";
import { formatMoney, type Money } from "@/lib/money";
import { inPositionOrder } from "@/lib/ordering";
import { keptPaymentsFrom, type KeptPayments } from "@/features/reimbursements/keptPayments";
import type { NamedLink } from "@/features/reimbursements/readLinks";
import { checkSplit } from "@/features/splits/checkSplit";
import { partsOfRows, type StoredPart } from "@/features/splits/readParts";
import { sharedParts } from "@/features/splits/splitRows";
import { rowLinksFrom, type RowLinks } from "./rowLinks";
import { splitFactsFrom, type SplitFacts } from "./rowSplitting";
import { rowTitle, type RowTitle } from "./rowTitle";

/** One part of a split row, as the list shows it under the row. */
type PartLine = {
  id: string;
  /** The owner's name for it. */
  name: string | null;
  type: string;
  categoryId: string | null;
  /** Its category, or that it's Personal. */
  detail: string;
  /** Its own amount, in the row's currency. */
  minor: number;
  /** Shown as the row's amounts are, and adding up to them. */
  amount: string;
  original: string | null;
};

export type RowSplit = {
  /** In the owner's order. */
  parts: PartLine[];
  /** The IDs of the parts a filter or the search found. Left out while nothing looks for one. */
  found?: readonly string[];
  /**
   * The parts are stored wrong. This list adds nothing up, so it still shows the
   * row and says so, where a figure would stop.
   */
  doesntAddUp?: true;
};

export type TransactionLine = RowTitle & KeptPayments & SplitFacts & {
  id: string;
  date: string;
  purpose: string | null;
  bankType: string | null;
  bankCategory: string | null;
  accountId: string;
  account: string;
  type: TransactionType | null;
  typeLabel: string | null;
  categoryId: string | null;
  category: string | null;
  /** The USD amount, which for a foreign row is the base amount from import. */
  amount: string;
  /** The one amount under it: a foreign row's own, or a bank-recorded original. */
  original: string | null;
  needsReview: boolean;
  paired: boolean;
  /** The other row, if it's in the same month. */
  pairedWith: { account: string; amount: string } | null;
  /** Only money in can be a reimbursement. */
  moneyIn: boolean;
  /** What it says about reimbursements: a payment paid back, or a reimbursement. */
  links: RowLinks | null;
  /** Only on a split row, and left out where the parts weren't read, as in Review. */
  split?: RowSplit;
  hidden: boolean;
};

type FilterOption = { id: string; name: string };

export type TransactionsScreenData = {
  /** Every row in the month, hidden ones too. The filters choose what shows. */
  lines: TransactionLine[];
  accounts: FilterOption[];
  categories: FilterOption[];
};

/** The parts of a stored row the list shows, so a reader can leave out the rest. */
export type TransactionsRow = Pick<
  StoredTransaction,
  | "id"
  | "accountId"
  | "postedOn"
  | "amount"
  | "base"
  | "original"
  | "description"
  | "note"
  | "purpose"
  | "bankType"
  | "bankCategory"
  | "type"
  | "categoryId"
  | "hidden"
  | "transferPairId"
  | "ppdId"
  | "orderingPartyId"
> & {
  /** What a split row was divided into. Review shows no parts, so it leaves them out. */
  parts?: readonly StoredPart[];
};

export type TransactionsSource = {
  rows: readonly TransactionsRow[];
  /** Every link. The other row can be in another month, or on an account that isn't shown. */
  links: readonly NamedLink[];
  accounts: readonly AccountRow[];
  categories: readonly CategoryRow[];
  /** The merchant keys of the shops with a row that was split. */
  splitShops: ReadonlySet<string>;
};

function toOption({ id, name }: FilterOption): FilterOption {
  return { id, name };
}

function byNewest(a: TransactionsRow, b: TransactionsRow): number {
  return b.postedOn.localeCompare(a.postedOn) || a.id.localeCompare(b.id);
}

/** Both banks print the original with no sign, so it takes the row's. */
function signedLike(original: Money, amount: Money): Money {
  const minor = Math.abs(original.minor);
  return { ...original, minor: amount.minor < 0 ? -minor : minor };
}

/**
 * Only one amount goes under the first. A foreign row shows what its account
 * holds, as Budget's Combined view does, so a bank-recorded original on that row
 * stays out of the list.
 */
function amountsOf({
  amount,
  base,
  original,
}: Pick<TransactionsRow, "amount" | "base" | "original">): Pick<
  TransactionLine,
  "amount" | "original"
> {
  if (amount.currency !== base.currency) {
    return { amount: formatMoney(base), original: formatMoney(amount) };
  }
  return {
    amount: formatMoney(amount),
    original: original ? formatMoney(signedLike(original.amount, amount)) : null,
  };
}

const PERSONAL_PART = "Personal, not in the budget";

/** Nothing for a row that isn't split. */
function splitOf(
  { id, type, amount, base, parts }: TransactionsRow,
  categoryNames: ReadonlyMap<string, string>,
): Pick<TransactionLine, "split"> {
  if (type !== "split" || parts === undefined) return {};

  const stored = partsOfRows([{ id, currency: amount.currency, parts }], (category) => category);
  const { problem } = checkSplit(amount, stored.map((part) => part.amount));
  // Only parts that add up have a share of a foreign row's dollars.
  const shown =
    problem === null
      ? sharedParts({ amount, base }, stored)
      : inPositionOrder(stored).map((part) => ({ ...part, base: part.amount }));
  return {
    split: {
      ...(problem === null ? {} : { doesntAddUp: true as const }),
      parts: shown.map((part) => ({
        id: part.id,
        name: part.name,
        type: part.type,
        categoryId: part.category,
        minor: part.amount.minor,
        detail:
          part.category === null
            ? PERSONAL_PART
            : (categoryNames.get(part.category) ?? "-"),
        ...amountsOf(part),
      })),
    },
  };
}

export function buildTransactionsScreen({
  rows,
  links,
  accounts,
  categories,
  splitShops,
}: TransactionsSource): TransactionsScreenData {
  const accountsById = new Map(accounts.map((row) => [row.id, row]));
  const namesById = new Map(categories.map((row) => [row.id, row.name]));
  const linksOf = rowLinksFrom(links, accounts);
  const keptPaymentsOf = keptPaymentsFrom(links, accounts);
  const splitFactsOf = splitFactsFrom(links, splitShops);

  function accountOf({ accountId }: TransactionsRow): AccountRow {
    const account = accountsById.get(accountId);
    if (account === undefined) throw new BudgetError("unknown-account");
    return account;
  }

  function pairedWith(row: TransactionsRow): TransactionLine["pairedWith"] {
    if (row.transferPairId === null) return null;

    const other = rows.find(
      ({ id, transferPairId }) =>
        transferPairId === row.transferPairId && id !== row.id,
    );
    return other === undefined
      ? null
      : { account: accountOf(other).name, amount: amountsOf(other).amount };
  }

  function toLine(row: TransactionsRow): TransactionLine {
    const category =
      row.categoryId === null ? null : (namesById.get(row.categoryId) ?? null);

    return {
      id: row.id,
      date: shortDate(row.postedOn),
      ...rowTitle(row),
      purpose: row.purpose ?? null,
      bankType: row.bankType ?? null,
      bankCategory: row.bankCategory ?? null,
      accountId: row.accountId,
      account: accountOf(row).name,
      type: row.type,
      typeLabel: row.type === null ? null : (TYPE_LABELS.get(row.type) ?? null),
      categoryId: row.categoryId,
      category,
      ...amountsOf(row),
      needsReview: needsReview({
        hidden: row.hidden,
        type: row.type,
        category,
      }),
      paired: row.transferPairId !== null,
      pairedWith: pairedWith(row),
      moneyIn: row.amount.minor > 0,
      links: linksOf(row),
      ...keptPaymentsOf(row),
      ...splitFactsOf(row),
      ...splitOf(row, namesById),
      hidden: row.hidden,
    };
  }

  return {
    lines: [...rows].sort(byNewest).map(toLine),
    accounts: [...accounts]
      .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
      .map(toOption),
    categories: categories.map(toOption),
  };
}
