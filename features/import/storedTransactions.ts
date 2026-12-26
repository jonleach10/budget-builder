import type { SupabaseClient } from "@supabase/supabase-js";
import type { CategorySource } from "@/features/categorize/pastCategories";
import type { TransactionType } from "@/features/categorize/transactionType";
import type { Money } from "@/lib/money";
import {
  LONG_READ,
  PAGE_CONCURRENCY,
  readAllRows,
  ReadRowsError,
  type CountOption,
  type ReadOptions,
  type RowQuery,
} from "@/lib/readAllRows";
import type { OriginalAmount, Transaction } from "./types";

export const STORED_COLUMNS =
  "id, account_id, fingerprint, posted_on, purchased_on, amount_minor, " +
  "currency, description, purpose, original_amount_minor, original_currency, " +
  "original_rate, bank_type, bank_category, ppd_id, ordering_party_id, " +
  "transfer_number, balance_minor, base_amount_minor, base_currency, type, " +
  "category_id, category_source, suggested_category_id, note, hidden, " +
  "possible_duplicate, transfer_pair_id";

/** A row of the transactions table, with the columns `STORED_COLUMNS` reads. */
export type StoredTransactionRow = {
  id: string;
  account_id: string;
  fingerprint: string;
  posted_on: string;
  purchased_on: string | null;
  amount_minor: number;
  currency: string;
  description: string;
  purpose: string | null;
  original_amount_minor: number | null;
  original_currency: string | null;
  original_rate: string | null;
  bank_type: string | null;
  bank_category: string | null;
  ppd_id: string | null;
  ordering_party_id: string | null;
  transfer_number: string | null;
  balance_minor: number | null;
  base_amount_minor: number;
  base_currency: string;
  type: string | null;
  category_id: string | null;
  category_source: string | null;
  suggested_category_id: string | null;
  note: string | null;
  hidden: boolean;
  possible_duplicate: boolean;
  transfer_pair_id: string | null;
};

/** A stored row: what the bank said, plus what's been decided about it. */
export type StoredTransaction = Transaction & {
  id: string;
  /** The USD amount locked at import. A parsed row doesn't have one yet. */
  base: Money;
  type: TransactionType | null;
  categoryId: string | null;
  categorySource: CategorySource | null;
  suggestedCategoryId: string | null;
  note: string | null;
  hidden: boolean;
  possibleDuplicate: boolean;
  transferPairId: string | null;
};

function originalOf(row: StoredTransactionRow): OriginalAmount | undefined {
  const { original_amount_minor: minor, original_currency: currency } = row;
  if (minor === null || currency === null) return undefined;
  return { amount: { minor, currency }, rate: row.original_rate ?? undefined };
}

export function toStoredTransaction(
  row: StoredTransactionRow,
): StoredTransaction {
  const { amount_minor: minor, balance_minor: balance, currency } = row;

  return {
    id: row.id,
    accountId: row.account_id,
    fingerprint: row.fingerprint,
    postedOn: row.posted_on,
    purchasedOn: row.purchased_on ?? undefined,
    amount: { minor, currency },
    description: row.description,
    purpose: row.purpose ?? undefined,
    original: originalOf(row),
    bankType: row.bank_type ?? undefined,
    bankCategory: row.bank_category ?? undefined,
    ppdId: row.ppd_id ?? undefined,
    orderingPartyId: row.ordering_party_id ?? undefined,
    transferNumber: row.transfer_number ?? undefined,
    balance: balance === null ? undefined : { minor: balance, currency },
    base: { minor: row.base_amount_minor, currency: row.base_currency },
    type: row.type as TransactionType | null,
    categoryId: row.category_id,
    categorySource: row.category_source as CategorySource | null,
    suggestedCategoryId: row.suggested_category_id,
    note: row.note,
    hidden: row.hidden,
    possibleDuplicate: row.possible_duplicate,
    transferPairId: row.transfer_pair_id,
  };
}

/** Dates are `posted_on`, as YYYY-MM-DD, and include both ends. */
export type StoredTransactionFilter = {
  from?: string;
  to?: string;
  /** Only rows whose category JL confirmed, the ones past categories learn from. */
  manualOnly?: boolean;
};

function storedRowsQuery(
  client: SupabaseClient,
  { from, to, manualOnly }: StoredTransactionFilter,
  options: CountOption,
): RowQuery<StoredTransactionRow> {
  let query = client.from("transactions").select(STORED_COLUMNS, options);
  if (from !== undefined) query = query.gte("posted_on", from);
  if (to !== undefined) query = query.lte("posted_on", to);
  if (manualOnly) query = query.eq("category_source", "manual");
  return query as unknown as RowQuery<StoredTransactionRow>;
}

/** Throws `ReadRowsError` if any page fails, so there's never a partial result. */
export async function readStoredTransactions(
  client: SupabaseClient,
  filter: StoredTransactionFilter = {},
): Promise<StoredTransaction[]> {
  const rows = await readAllRows(
    (options) => storedRowsQuery(client, filter, options),
    ["id"],
    // Import is the only caller, for the rows near an upload's dates.
    { operation: "read-nearby-rows" },
  );
  return rows.map(toStoredTransaction);
}

/** Review never shows a purchase date, balance or rate, so it doesn't read them. */
const NOT_IN_REVIEW = ["purchased_on", "balance_minor", "original_rate"] as const;

export type ReviewRow = Omit<StoredTransactionRow, (typeof NOT_IN_REVIEW)[number]>;

export const REVIEW_COLUMNS = STORED_COLUMNS.split(", ")
  .filter((column) => !(NOT_IN_REVIEW as readonly string[]).includes(column))
  .join(", ");

/** A row as Review reads it: the three columns it never shows read as absent. */
export function fromReviewRow(row: ReviewRow): StoredTransaction {
  return toStoredTransaction({
    ...row,
    purchased_on: null,
    balance_minor: null,
    original_rate: null,
  });
}

/**
 * Every row the Review inbox can show, as PostgREST filters, with `hidden` false:
 * in review (no type, or Spending with no category), open to pairing (no type,
 * or a Transfer with no pair), or a possible duplicate. A stored category always
 * names a category with a name (a foreign key and `filled_text`), so "no
 * category" is `category_id is null`, as `needsReview` reads it.
 */
export const OPEN_IN_REVIEW =
  "type.is.null," +
  "and(type.eq.spending,category_id.is.null)," +
  "and(type.eq.transfer,transfer_pair_id.is.null)," +
  "possible_duplicate.eq.true";

/**
 * Every page `readAllRows` asks for at once with the first, so an inbox of up
 * to 4,999 open rows (years of statements at ten times the seed) takes one
 * round trip. A short inbox costs empty requests in the same round.
 */
const REVIEW_READ: ReadOptions = {
  firstWave: 1 + PAGE_CONCURRENCY,
  operation: "read-review-rows",
};

/**
 * The rows the Review inbox can show, on every account, in every month. Rows
 * that are decided, paired or hidden aren't read. Throws `ReadRowsError` if any
 * page fails.
 */
export async function readReviewRows(
  client: SupabaseClient,
): Promise<StoredTransaction[]> {
  const rows = await readAllRows(
    (options) =>
      client
        .from("transactions")
        .select(REVIEW_COLUMNS, options)
        .eq("hidden", false)
        .or(OPEN_IN_REVIEW) as unknown as RowQuery<ReviewRow>,
    ["id"],
    REVIEW_READ,
  );
  return rows.map(fromReviewRow);
}

/**
 * Every reimbursement that isn't hidden, on every account, in every month, in
 * Review's columns. Its links say which ones still wait for a payment. Throws
 * `ReadRowsError` if any page fails.
 */
export async function readReimbursementRows(
  client: SupabaseClient,
): Promise<StoredTransaction[]> {
  const rows = await readAllRows(
    (options) =>
      client
        .from("transactions")
        .select(REVIEW_COLUMNS, options)
        .eq("hidden", false)
        .eq("type", "reimbursement") as unknown as RowQuery<ReviewRow>,
    ["id"],
    { operation: "read-reimbursements" },
  );
  return rows.map(fromReviewRow);
}

/** IDs per request, so the request's address stays short. */
const IDS_PER_READ = 100;

/** How Postgres writes a UUID, the only form a stored row's ID comes in. */
const STORED_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function isStoredId(id: unknown): id is string {
  return typeof id === "string" && STORED_ID.test(id);
}

/**
 * The stored rows with these IDs, in Review's columns, read in parallel batches.
 * An ID that isn't in a stored ID's form can't match one, and asking for it
 * would fail the whole read, so it's left out, as a missing row is. Throws
 * `ReadRowsError` if any batch fails.
 */
export async function readReviewRowsById(
  client: SupabaseClient,
  ids: readonly string[],
): Promise<StoredTransaction[]> {
  const wanted = [...new Set(ids.filter(isStoredId))];
  const batches: string[][] = [];
  for (let start = 0; start < wanted.length; start += IDS_PER_READ) {
    batches.push(wanted.slice(start, start + IDS_PER_READ));
  }
  const pages = await Promise.all(
    batches.map((batch) =>
      readAllRows(
        () =>
          client
            .from("transactions")
            .select(REVIEW_COLUMNS)
            .in("id", batch) as unknown as RowQuery<ReviewRow>,
        ["id"],
        { operation: "read-rows-by-id" },
      ),
    ),
  );
  return pages.flat().map(fromReviewRow);
}

/**
 * The rows past categories learn from, as PostgREST filters: a category the owner
 * confirmed, or a split, which has no category of its own and makes its merchant
 * a mixed one.
 */
export const TEACHES_CATEGORIES = "category_source.eq.manual,type.eq.split";

/** A row whose category the owner confirmed, or a split one, with what past categories read. */
export type ConfirmedRow = Pick<
  Transaction,
  "accountId" | "description" | "ppdId" | "orderingPartyId"
> & { categoryId: string | null; type: string | null };

type ConfirmedRowColumns = {
  account_id: string;
  description: string;
  ppd_id: string | null;
  ordering_party_id: string | null;
  category_id: string | null;
  type: string | null;
};

/**
 * Every row whose category the owner confirmed (a `manual` source) or that they
 * split, in every month, with only the columns past categories read. It doesn't
 * read `id`, so a row that a save during the read pushes onto the next page can
 * come back twice, as with a page-by-page read. Throws `ReadRowsError` if any page
 * fails.
 */
export async function readConfirmedRows(
  client: SupabaseClient,
): Promise<ConfirmedRow[]> {
  const rows = await readAllRows(
    (options) =>
      client
        .from("transactions")
        .select(
          "account_id, description, ppd_id, ordering_party_id, category_id, type",
          options,
        )
        .or(TEACHES_CATEGORIES) as unknown as RowQuery<ConfirmedRowColumns>,
    ["id"],
    // Every confirmed row of every date, so it often passes a page.
    { ...LONG_READ, operation: "read-confirmed-rows" },
  );
  return rows.map((row) => ({
    accountId: row.account_id,
    description: row.description,
    ppdId: row.ppd_id ?? undefined,
    orderingPartyId: row.ordering_party_id ?? undefined,
    categoryId: row.category_id,
    type: row.type,
  }));
}

/**
 * Whether any row is stored, on these accounts, or on any account for null.
 * Throws `ReadRowsError` if the read fails.
 */
export async function hasStoredRows(
  client: SupabaseClient,
  accountIds: readonly string[] | null,
): Promise<boolean> {
  if (accountIds !== null && accountIds.length === 0) return false;
  const query = client.from("transactions").select("id");
  const { data, error } = await (accountIds === null
    ? query
    : query.in("account_id", [...accountIds])
  ).limit(1);
  if (error || data === null) throw new ReadRowsError("read-any-row");
  return data.length > 0;
}
