import type { SupabaseClient } from "@supabase/supabase-js";
import { serverClient } from "@/features/auth/requireSession";
import {
  orNull,
  readAccounts,
  readCategories,
  type CountriesRead,
} from "@/features/budget/loadScreens";
import { addMonths } from "@/features/budget/months";
import { addDays } from "@/features/fx/dates";
import type { StoredTransactionRow } from "@/features/import/storedTransactions";
import type { TransactionType } from "@/features/categorize/transactionType";
import { reportFrom } from "@/features/monitoring/report";
import { readNamedLinks } from "@/features/reimbursements/readLinks";
import { withShownAccounts } from "@/features/settings/shownCountries";
import { SplitError } from "@/features/splits/errors";
import { PART_COLUMNS, type StoredPart } from "@/features/splits/readParts";
import { readSplitShops } from "@/features/splits/splitShops";
import {
  readAllRows,
  type CountOption,
  type RowQuery,
} from "@/lib/readAllRows";
import { settle, unsettle } from "@/lib/settled";
import {
  buildTransactionsScreen,
  type TransactionsRow,
  type TransactionsScreenData,
} from "./transactionsScreenData";

const report = reportFrom("/transactions");

/** The reader's dates include both ends, so this ends on the month's last day. */
export function monthRange(month: string): { from: string; to: string } {
  return {
    from: `${month}-01`,
    to: addDays(`${addMonths(month, 1)}-01`, -1),
  };
}

/** The stored columns the list shows. A row's fingerprint and the rest stay unread. */
export const ROW_COLUMNS =
  "id, account_id, posted_on, amount_minor, currency, description, purpose, " +
  "original_amount_minor, original_currency, bank_type, bank_category, " +
  "base_amount_minor, base_currency, type, category_id, note, hidden, " +
  "transfer_pair_id, ppd_id, ordering_party_id";

const LIST_COLUMNS = `${ROW_COLUMNS}, ${PART_COLUMNS}`;

export type ListRow = Pick<
  StoredTransactionRow,
  | "id"
  | "account_id"
  | "posted_on"
  | "amount_minor"
  | "currency"
  | "description"
  | "purpose"
  | "original_amount_minor"
  | "original_currency"
  | "bank_type"
  | "bank_category"
  | "base_amount_minor"
  | "base_currency"
  | "type"
  | "category_id"
  | "note"
  | "hidden"
  | "transfer_pair_id"
  | "ppd_id"
  | "ordering_party_id"
> & { parts: readonly StoredPart[] };

/** As `toStoredTransaction` reads a stored row, for the columns the list shows. */
export function toListRow(row: ListRow): TransactionsRow {
  const { original_amount_minor: original, original_currency: currency } = row;
  return {
    id: row.id,
    accountId: row.account_id,
    postedOn: row.posted_on,
    amount: { minor: row.amount_minor, currency: row.currency },
    base: { minor: row.base_amount_minor, currency: row.base_currency },
    original:
      original === null || currency === null
        ? undefined
        : { amount: { minor: original, currency } },
    description: row.description,
    note: row.note,
    purpose: row.purpose ?? undefined,
    bankType: row.bank_type ?? undefined,
    bankCategory: row.bank_category ?? undefined,
    type: row.type as TransactionType | null,
    categoryId: row.category_id,
    hidden: row.hidden,
    transferPairId: row.transfer_pair_id,
    ppdId: row.ppd_id ?? undefined,
    orderingPartyId: row.ordering_party_id ?? undefined,
    parts: row.parts,
  };
}

/** Every row in the month, hidden ones too, since the filters can show them. */
async function readMonthRows(
  client: SupabaseClient,
  month: string,
): Promise<TransactionsRow[]> {
  const { from, to } = monthRange(month);
  const rows = await readAllRows(
    (options: CountOption) =>
      client
        .from("transactions")
        .select(LIST_COLUMNS, options)
        .gte("posted_on", from)
        .lte("posted_on", to) as unknown as RowQuery<ListRow>,
    ["id"],
    { operation: "read-month-rows" },
  );
  return rows.map(toListRow);
}

/**
 * With US Only, German accounts and their rows are left out of the list and the
 * filters. A link to one of those rows still counts, and doesn't name it. The
 * countries setting is read alongside the rows, and a failed settings read
 * throws, as it did when the page read it first.
 */
export async function loadTransactionsScreen(
  month: string,
  countriesRead: CountriesRead,
): Promise<TransactionsScreenData | null> {
  return orNull(async () => {
    const countries = settle(Promise.resolve(countriesRead));
    const client = await serverClient();
    const reads = settle(
      Promise.all([
        readMonthRows(client, month),
        readAccounts(client),
        readCategories(client),
        readNamedLinks(client),
        readSplitShops(client),
      ]),
    );
    const shown = unsettle(await countries);
    const [rows, accounts, categories, links, splitShops] = unsettle(await reads);
    const screen = buildTransactionsScreen(
      withShownAccounts({ rows, accounts, categories, links, splitShops }, shown),
    );
    if (screen.lines.some(({ split }) => split?.doesntAddUp)) {
      report(new SplitError("bad-split"));
    }
    return screen;
  }, report);
}
