import type { SupabaseClient } from "@supabase/supabase-js";
import { readAccounts, readCategories, type CountriesRead } from "@/features/budget/readScreens";
import { isStoredId } from "@/features/import/storedTransactions";
import type { Reporter } from "@/features/monitoring/reporter";
import { readReimbursementLinks } from "@/features/reimbursements/readLinks";
import { shownAccounts } from "@/features/settings/shownCountries";
import type { RowQuery } from "@/lib/readAllRows";
import { readByIds } from "@/lib/readByIds";
import { ROW_LIMIT, type RowsForTrip } from "./bulkTrip";
import { FIGURE_COLUMNS, withoutText, type FigureRow } from "./tripRowColumns";
import { toRowTrip, tripChoices } from "./rowTrip";
import { tripLedger, type StoredTripRow, type TripContext } from "./tripLedger";
import { readTripCategories, readTrips } from "./tripStore";
import { tripTotals } from "./tripTotals";

export type RowsForTripResult = { ok: true; read: RowsForTrip } | { ok: false; message: string };

const NOT_LOADED: RowsForTripResult = {
  ok: false,
  message: "The trips can't be loaded. Close this, then try again.",
};

/** Stands for whichever trip is chosen, because every trip adds up a row the same way. */
const ANY_TRIP = "any-trip";

/** What a trip's own total would be with these rows and no others. */
function countedFor(rows: readonly StoredTripRow[], context: TripContext): RowsForTrip["counted"] {
  const inTrip = rows.map((row) => ({ ...row, trip_id: ANY_TRIP, trip_category_id: null }));
  const { total, countedRows } = tripTotals({ rows: tripLedger(inTrip, context), categories: [] });
  return { minor: total, rows: countedRows };
}

function areRowIds(ids: unknown): ids is string[] {
  return Array.isArray(ids) && ids.length > 0 && ids.length <= ROW_LIMIT && ids.every(isStoredId);
}

/**
 * What the dialog for these rows opens with, read all at once. A row that was split
 * since, is gone, or is on an account that isn't shown is left out. A failed read is
 * reported.
 */
export async function loadRowsForTrip(
  client: SupabaseClient,
  ids: readonly string[],
  countriesRead: CountriesRead,
  report: Reporter,
): Promise<RowsForTripResult> {
  if (!areRowIds(ids)) return NOT_LOADED;
  try {
    const [countries, stored, links, accounts, categories, trips, tripCategories] =
      await Promise.all([
        countriesRead,
        readByIds<FigureRow>(
          ids,
          (batch) =>
            client
              .from("transactions")
              .select(FIGURE_COLUMNS)
              .in("id", batch) as unknown as RowQuery<FigureRow>,
          "read-rows-by-id",
        ),
        readReimbursementLinks(client),
        readAccounts(client),
        readCategories(client),
        readTrips(client),
        readTripCategories(client),
      ]);

    const shown = new Set(shownAccounts(accounts, countries).map(({ id }) => id));
    const rows = stored
      .filter(({ account_id, type }) => shown.has(account_id) && type !== "split")
      .map(withoutText);
    return {
      ok: true,
      read: {
        choices: tripChoices(trips, tripCategories),
        rows: rows.map((row) => ({ id: row.id, trip: toRowTrip(row) })),
        counted: countedFor(rows, { accounts, categories, links, countries }),
      },
    };
  } catch (error) {
    report(error);
    return NOT_LOADED;
  }
}
