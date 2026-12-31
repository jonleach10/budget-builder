import type { SupabaseClient } from "@supabase/supabase-js";
import {
  readAccounts,
  readList,
  type CountriesRead,
} from "@/features/budget/loadScreens";
import { merchantKey } from "@/features/categorize/pastCategories";
import { addDays } from "@/features/fx/dates";
import { isStoredId } from "@/features/import/storedTransactions";
import type { Reporter } from "@/features/monitoring/reporter";
import { shownAccounts } from "@/features/settings/shownCountries";
import { tripChoices, type TripChoice } from "@/features/trips/rowTrip";
import { readTripCategories, readTrips } from "@/features/trips/tripStore";
import {
  LONG_READ,
  readAllRows,
  type CountOption,
  type RowQuery,
} from "@/lib/readAllRows";
import { readByIds } from "@/lib/readByIds";
import type { SplitReads } from "./partTrips";
import type { ShopRow } from "./pastBills";
import { PART_COLUMNS, PART_TRIP_COLUMNS, partsOfRows, type StoredPart } from "./readParts";
import { partTripsOf, type TripHolder } from "./storedTrips";

/** 13 months, which holds the bill of a year ago with some days to spare. */
const DAYS_BACK = 396;

const KEY_COLUMNS = "id, account_id, description, ppd_id, ordering_party_id";

/** A row, with what its merchant key is made from. */
type KeyRow = {
  id: string;
  account_id: string;
  description: string;
  ppd_id: string | null;
  ordering_party_id: string | null;
};

/** The charge being split, as the first read finds it, with its trip and its parts'. */
type ChargeRow = KeyRow & TripHolder & { posted_on: string; currency: string };

const CHARGE_COLUMNS =
  `${KEY_COLUMNS}, posted_on, currency, type, trip_id, trip_category_id, ${PART_TRIP_COLUMNS}`;

const BILL_COLUMNS =
  `id, posted_on, amount_minor, currency, note, type, category_id, hidden, ${PART_COLUMNS}`;

type BillRow = {
  id: string;
  posted_on: string;
  amount_minor: number;
  currency: string;
  note: string | null;
  type: string | null;
  category_id: string | null;
  hidden: boolean;
  parts: readonly StoredPart[];
};

function keyOf({ ppd_id, ordering_party_id, description }: KeyRow): string | undefined {
  return merchantKey({
    ppdId: ppd_id ?? undefined,
    orderingPartyId: ordering_party_id ?? undefined,
    description,
  });
}

function toShopRow(row: BillRow): ShopRow {
  return {
    id: row.id,
    postedOn: row.posted_on,
    amount: { minor: row.amount_minor, currency: row.currency },
    type: row.type,
    category: row.category_id,
    hidden: row.hidden,
    name: row.note,
  };
}

/**
 * The rows that could be from the charge's shop, with what says whether they are.
 * The shop is compared here and never asked for, because a read's filters are part
 * of its address, and the database's host logs addresses.
 */
function readKeys(client: SupabaseClient, charge: ChargeRow): Promise<KeyRow[]> {
  return readAllRows(
    (options: CountOption) =>
      client
        .from("transactions")
        .select(KEY_COLUMNS, options)
        .eq("currency", charge.currency)
        .eq("hidden", false)
        .gte(
          "posted_on",
          addDays(charge.posted_on, -DAYS_BACK),
        ) as unknown as RowQuery<KeyRow>,
    ["id"],
    // More than a year of rows often passes a page.
    { ...LONG_READ, operation: "read-shop-rows" },
  );
}

/** The shop's rows in the charge's currency, the charge among them. A row with no shop has none. */
async function readShopRows(
  client: SupabaseClient,
  charge: ChargeRow,
  isShown: (accountId: string) => boolean,
): Promise<BillRow[]> {
  const key = keyOf(charge);
  if (key === undefined) return [];

  const keys = await readKeys(client, charge);
  return readByIds(
    keys.filter((row) => isShown(row.account_id) && keyOf(row) === key).map(({ id }) => id),
    (batch) =>
      client
        .from("transactions")
        .select(BILL_COLUMNS)
        .in("id", batch) as unknown as RowQuery<BillRow>,
    "read-shop-rows",
  );
}

/** Null if they can't be read, which is reported. The bills don't need them. */
async function readTripChoices(
  client: SupabaseClient,
  report: Reporter,
): Promise<TripChoice[] | null> {
  try {
    const [trips, categories] = await Promise.all([readTrips(client), readTripCategories(client)]);
    return tripChoices(trips, categories);
  } catch (error) {
    report(error);
    return null;
  }
}

/**
 * The bills the Split form suggests parts from: the same shop's rows and their
 * parts, from 13 months before this one on. Later ones are there because a name can
 * have been sorted on one, and because a purchase on one isn't due any more. The
 * trips a part can be in come with them, read beside the row, and are null alone if
 * only they can't be read. Null if another read fails, which is reported.
 */
export async function loadShopBills(
  client: SupabaseClient,
  id: string,
  countriesRead: CountriesRead,
  report: Reporter,
): Promise<SplitReads | "missing" | null> {
  if (!isStoredId(id)) return "missing";
  try {
    const [countries, accounts, [charge], choices] = await Promise.all([
      countriesRead,
      readAccounts(client),
      readList<ChargeRow>(
        client.from("transactions").select(CHARGE_COLUMNS).eq("id", id),
        "read-row",
      ),
      readTripChoices(client, report),
    ]);
    if (charge === undefined) return "missing";

    const shown = new Set(shownAccounts(accounts, countries).map((account) => account.id));
    const rows = await readShopRows(client, charge, (accountId) => shown.has(accountId));
    return {
      rows: rows.map(toShopRow),
      parts: partsOfRows(rows, (category) => category),
      trips: choices === null ? null : partTripsOf(charge, choices),
    };
  } catch (error) {
    report(error);
    return null;
  }
}
