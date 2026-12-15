import type { SupabaseClient } from "@supabase/supabase-js";
import { serverClient } from "@/features/auth/requireSession";
import {
  orNull,
  readAccounts,
  readCategories,
  readPairingAccounts,
} from "@/features/budget/loadScreens";
import {
  hasStoredRows,
  readConfirmedRows,
  readReviewRows,
  readReviewRowsById,
  type StoredTransaction,
} from "@/features/import/storedTransactions";
import type { Countries } from "@/features/settings/countries";
import { shownAccounts, withShownAccounts } from "@/features/settings/shownCountries";
import { buildReviewInbox, type ReviewInbox, type ReviewSource } from "./reviewInbox";

/** The countries setting, or its read still running, so it can run with the rest. */
export type CountriesRead = Countries | null | PromiseLike<Countries | null>;

export type ReviewReads = {
  /** Rows to read by ID as well, such as the rows an accept just saved. */
  alsoIds?: readonly string[];
  /**
   * For a rule's sort, which needs only the rows in review. Past categories and
   * the empty state aren't worked out from this source, so `confirmed` is left
   * empty and `anyStored` true, and neither is read.
   */
  forSorting?: boolean;
};

function uniqueById(rows: readonly StoredTransaction[]): StoredTransaction[] {
  return [...new Map(rows.map((row) => [row.id, row])).values()];
}

/**
 * Reads what Review shows and learns from, all at once: the rows the inbox can
 * show, in every month, and the rows whose category the owner confirmed, which
 * past categories learn from. Decided rows aren't read, apart from `alsoIds`.
 * With US Only, German accounts and their rows are left out, so the inbox, its
 * rule offers and a rule's sort never see or change them. Throws if any read
 * fails.
 */
export async function readReviewSource(
  client: SupabaseClient,
  thisMonth: string,
  countriesRead: CountriesRead,
  { alsoIds = [], forSorting = false }: ReviewReads = {},
): Promise<ReviewSource> {
  const [countries, open, byId, confirmed, accounts, pairingAccounts, categories] =
    await Promise.all([
      countriesRead,
      readReviewRows(client),
      readReviewRowsById(client, alsoIds),
      forSorting ? [] : readConfirmedRows(client),
      readAccounts(client),
      readPairingAccounts(client),
      readCategories(client),
    ]);

  const shown = withShownAccounts(
    { rows: uniqueById([...open, ...byId]), accounts },
    countries,
  );
  const shownIds = new Set(shown.accounts.map(({ id }) => id));
  const confirmedShown = confirmed.filter(({ accountId }) => shownIds.has(accountId));

  return {
    rows: shown.rows,
    confirmed: confirmedShown,
    anyStored:
      forSorting ||
      shown.rows.length > 0 ||
      confirmedShown.length > 0 ||
      // Only an inbox with nothing open and nothing confirmed asks again.
      (await hasStoredRows(
        client,
        shown.accounts.length === accounts.length ? null : [...shownIds],
      )),
    accounts: shown.accounts,
    pairingAccounts,
    categories,
    thisMonth,
  };
}

/**
 * The stored rows with these IDs on the accounts shown, for a check on rows the
 * browser named. Throws if any read fails.
 */
export async function readShownRowsById(
  client: SupabaseClient,
  ids: readonly string[],
  countriesRead: CountriesRead,
): Promise<StoredTransaction[]> {
  const [countries, rows, accounts] = await Promise.all([
    countriesRead,
    readReviewRowsById(client, ids),
    readAccounts(client),
  ]);
  const shown = new Set(shownAccounts(accounts, countries).map(({ id }) => id));
  return rows.filter(({ accountId }) => shown.has(accountId));
}

export async function loadReviewInbox(
  thisMonth: string,
  countries: CountriesRead,
): Promise<ReviewInbox | null> {
  return orNull(async () =>
    buildReviewInbox(
      await readReviewSource(await serverClient(), thisMonth, countries),
    ),
  );
}
