import type { SupabaseClient } from "@supabase/supabase-js";
import { serverClient } from "@/features/auth/requireSession";
import {
  orNull,
  readAccounts,
  readCategories,
  readPairingAccounts,
} from "@/features/budget/loadScreens";
import type { AccountRow, CategoryRow } from "@/features/budget/rows";
import type { PairingAccount } from "@/features/categorize/pairTransfers";
import {
  hasStoredRows,
  readConfirmedRows,
  readReimbursementRows,
  readReviewRows,
  readReviewRowsById,
  type ConfirmedRow,
  type StoredTransaction,
} from "@/features/import/storedTransactions";
import { reportFrom } from "@/features/monitoring/report";
import { readNamedLinks } from "@/features/reimbursements/readLinks";
import type { Countries } from "@/features/settings/countries";
import { settle, unsettle } from "@/lib/settled";
import { shownAccounts, withShownAccounts } from "@/features/settings/shownCountries";
import { buildReviewInbox, type ReviewInbox, type ReviewSource } from "./reviewInbox";

const report = reportFrom("/review");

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
  const [reads, byId] = await Promise.all([
    startReviewReads(client, countriesRead, forSorting),
    readReviewRowsById(client, alsoIds),
  ]);
  return sourceFrom(client, thisMonth, reads, byId, [], forSorting);
}

type ReviewReadsDone = {
  countries: Countries | null;
  open: StoredTransaction[];
  confirmed: ConfirmedRow[];
  accounts: AccountRow[];
  pairingAccounts: PairingAccount[];
  categories: CategoryRow[];
};

/** Every read `readReviewSource` makes but the rows by ID, all at once. */
async function startReviewReads(
  client: SupabaseClient,
  countriesRead: CountriesRead,
  forSorting: boolean,
): Promise<ReviewReadsDone> {
  const [countries, open, confirmed, accounts, pairingAccounts, categories] =
    await Promise.all([
      countriesRead,
      readReviewRows(client),
      forSorting ? [] : readConfirmedRows(client),
      readAccounts(client),
      readPairingAccounts(client),
      readCategories(client),
    ]);
  return { countries, open, confirmed, accounts, pairingAccounts, categories };
}

/** A written row whose category is now confirmed, as the confirmed read gives it. */
function asConfirmed(row: StoredTransaction): ConfirmedRow {
  return {
    accountId: row.accountId,
    description: row.description,
    ppdId: row.ppdId,
    orderingPartyId: row.orderingPartyId,
    categoryId: row.categoryId,
    type: row.type,
  };
}

/**
 * The source for an accept's rule offer, read while the accept writes: every read
 * but the accepted rows starts now, and `finish` takes the rows the writes gave
 * back, as they're now stored. The rows read now may show an accepted row before
 * or after its write; the written copy wins either way. A written row with a
 * confirmed category joins the confirmed rows, which can then hold it twice if
 * the confirmed read saw the write. Past categories and rule offers only ask
 * which categories a merchant has, so a repeat changes nothing.
 */
export function readReviewSourceAround(
  client: SupabaseClient,
  thisMonth: string,
  countriesRead: CountriesRead,
): { finish(written: readonly StoredTransaction[]): Promise<ReviewSource> } {
  const reads = settle(startReviewReads(client, countriesRead, false));
  return {
    finish: async (written) =>
      sourceFrom(
        client,
        thisMonth,
        unsettle(await reads),
        written,
        written.filter(({ categorySource }) => categorySource === "manual").map(asConfirmed),
        false,
      ),
  };
}

async function sourceFrom(
  client: SupabaseClient,
  thisMonth: string,
  { countries, open, confirmed: read, accounts, pairingAccounts, categories }: ReviewReadsDone,
  byId: readonly StoredTransaction[],
  alsoConfirmed: readonly ConfirmedRow[],
  forSorting: boolean,
): Promise<ReviewSource> {
  const confirmed = [...read, ...alsoConfirmed];
  const shown = withShownAccounts(
    { rows: uniqueById([...open, ...byId]), accounts },
    countries,
  );
  const shownIds = new Set(shown.accounts.map(({ id }) => id));
  const confirmedShown = confirmed.filter(({ accountId }) => shownIds.has(accountId));

  return {
    rows: shown.rows,
    confirmed: confirmedShown,
    // `loadReviewInbox` reads these for the screen. Nothing else needs them.
    reimbursements: [],
    links: [],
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

/** The reimbursements and links are read alongside the rest, in the same round trip. */
export async function loadReviewInbox(
  thisMonth: string,
  countries: CountriesRead,
): Promise<ReviewInbox | null> {
  return orNull(async () => {
    const client = await serverClient();
    const [source, reimbursements, links] = await Promise.all([
      readReviewSource(client, thisMonth, countries),
      readReimbursementRows(client),
      readNamedLinks(client),
    ]);
    const shown = new Set(source.accounts.map(({ id }) => id));
    return buildReviewInbox({
      ...source,
      links,
      reimbursements: reimbursements.filter(({ accountId }) => shown.has(accountId)),
    });
  }, report);
}
