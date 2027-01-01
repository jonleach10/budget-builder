import type { SupabaseClient } from "@supabase/supabase-js";
import { serverClient } from "@/features/auth/requireSession";
import {
  orNull,
  readAccounts,
  readCategories,
  type CountriesRead,
} from "@/features/budget/readScreens";
import type { CategoryRow, TransactionRow } from "@/features/budget/rows";
import { isStoredId } from "@/features/import/storedTransactions";
import { reportFrom } from "@/features/monitoring/report";
import { readNamedLinks, readReimbursementLinks } from "@/features/reimbursements/readLinks";
import type { Countries } from "@/features/settings/countries";
import { withShownAccounts } from "@/features/settings/shownCountries";
import {
  ROW_COLUMNS,
  toListRow,
  type ListRow,
} from "@/features/transactions/readTransactions";
import {
  buildTransactionsScreen,
  type TransactionLine,
} from "@/features/transactions/transactionsScreenData";
import { readAllRows, type CountOption, type RowQuery } from "@/lib/readAllRows";
import { settle, unsettle } from "@/lib/settled";
import { buildTripPage, type TripPage } from "./tripPage";
import { rowsIn, type StoredTripRow } from "./tripLedger";
import {
  FIGURE_COLUMNS,
  TRIP_COLUMNS,
  withoutText,
  type FigureRow,
} from "./tripRowColumns";
import { buildTripsList, type TripsList } from "./tripsList";
import { readTripCategories, readTrips } from "./tripStore";

const reportList = reportFrom("/trips");
const reportTrip = reportFrom("/trips/[id]");

const PAGE_COLUMNS = `${ROW_COLUMNS}, ${TRIP_COLUMNS}`;

type PageRow = ListRow & StoredTripRow;

/**
 * The rows with something in one trip, or in any, whatever month they're in. A split
 * row is in none itself, so every split row comes with its parts, and the ones with
 * no part in a trip are dropped once they're here. That keeps it to one request.
 */
function readTripRows<Row extends Pick<TransactionRow, "id">>(
  client: SupabaseClient,
  columns: string,
  tripId: string | null,
): Promise<Row[]> {
  const inTrip = tripId === null ? "trip_id.not.is.null" : `trip_id.eq.${tripId}`;
  return readAllRows(
    (options: CountOption) =>
      client
        .from("transactions")
        .select(columns, options)
        .or(`${inTrip},type.eq.split`) as unknown as RowQuery<Row>,
    ["id"],
    { operation: "read-trip-rows" },
  );
}

/**
 * Starts the countries setting's read with the others, one round trip. A failed
 * settings read throws, as it does on every screen.
 */
async function withCountries<Reads>(
  countriesRead: CountriesRead,
  read: (client: SupabaseClient) => Promise<Reads>,
): Promise<{ countries: Countries | null; reads: Reads }> {
  const countries = settle(Promise.resolve(countriesRead));
  const reads = settle(serverClient().then(read));
  return { countries: unsettle(await countries), reads: unsettle(await reads) };
}

/** Every trip with its figures. Null if a read fails, which is reported. */
export async function loadTripsList(countriesRead: CountriesRead): Promise<TripsList | null> {
  return orNull(async () => {
    const { countries, reads } = await withCountries(countriesRead, (client) =>
      Promise.all([
        readTrips(client),
        readTripCategories(client),
        readTripRows<FigureRow>(client, FIGURE_COLUMNS, null),
        readReimbursementLinks(client),
        readAccounts(client),
        readCategories(client),
      ]),
    );
    const [trips, tripCategories, rows, links, accounts, categories] = reads;
    return buildTripsList({
      trips,
      tripCategories,
      rows: rows.map(withoutText),
      links,
      accounts,
      categories,
      countries,
    });
  }, reportList);
}

export type TripScreenData = {
  page: TripPage;
  /** Its bank rows on shown accounts, as Edit Row takes them. */
  lines: TransactionLine[];
  /** The budget's categories, for Edit Row. */
  categories: Pick<CategoryRow, "id" | "name">[];
};

/**
 * One trip's page. "missing" for an address that names no trip, such as one that was
 * deleted, and null if a read fails, which is reported.
 */
export async function loadTrip(
  id: string,
  countriesRead: CountriesRead,
): Promise<TripScreenData | "missing" | null> {
  if (!isStoredId(id)) return "missing";
  return orNull<TripScreenData | "missing">(async () => {
    const { countries, reads } = await withCountries(countriesRead, (client) =>
      Promise.all([
        readTrips(client),
        readTripCategories(client, id),
        readTripRows<PageRow>(client, PAGE_COLUMNS, id),
        readNamedLinks(client),
        readAccounts(client),
        readCategories(client),
      ]),
    );
    const [trips, tripCategories, rows, links, accounts, categories] = reads;
    const trip = trips.find((one) => one.id === id);
    if (trip === undefined) return "missing";

    const context = { links, accounts, categories, countries };
    const { lines, categories: options } = buildTransactionsScreen(
      withShownAccounts(
        {
          rows: rowsIn(rows, id).map(toListRow),
          links,
          accounts,
          categories,
          // Only a row's own Split button asks for these, and the page has none.
          splitShops: new Set<string>(),
        },
        countries,
      ),
    );
    return {
      page: buildTripPage({ trip, tripCategories, rows, ...context }),
      lines,
      categories: options,
    };
  }, reportTrip);
}
