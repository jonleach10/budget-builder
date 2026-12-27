import {
  toLedger,
  type AccountRow,
  type CategoryRow,
  type LedgerRow,
  type TransactionRow,
} from "@/features/budget/rows";
import type { ReimbursementLink } from "@/features/reimbursements/countedAmounts";
import type { Countries } from "@/features/settings/countries";
import { shownCountries } from "@/features/settings/shownCountries";
import type { StoredPart } from "@/features/splits/readParts";
import type { Trip } from "@/features/splits/splitStore";
import { lineIdOf, type TripRow } from "./tripTotals";

/** A stored row with its trip. A split one is in none itself, and each part has its own. */
export type StoredTripRow = TransactionRow &
  Trip & { parts: readonly (StoredPart & Trip)[] };

/** What a trip's figures and its page need beside its own rows. */
export type TripContext = {
  /** Every account, because a row on a hidden one is counted as left out. */
  accounts: readonly AccountRow[];
  /** The budget's categories. */
  categories: readonly CategoryRow[];
  links: readonly ReimbursementLink[];
  countries: Countries | null;
};

/** One line of a trip: a row, or one part of a split one. */
export type TripLedgerRow = LedgerRow &
  Pick<TripRow, "hidden" | "tripCategoryId" | "onShownAccount"> & { tripId: string };

type Holder = Trip & { id: string };

/** What can be in a trip: the row itself, or a split row's parts. */
function holdersOf(row: StoredTripRow): readonly Holder[] {
  return row.type === "split" ? row.parts : [row];
}

/**
 * The bank rows with something in the trip, or in one of its trip categories. Hidden
 * rows are here too, and rows on hidden accounts, because deleting it changes them.
 */
export function rowsIn<Row extends StoredTripRow>(
  rows: readonly Row[],
  tripId: string,
  tripCategoryId?: string,
): Row[] {
  return rows.filter((row) =>
    holdersOf(row).some(
      (holder) =>
        holder.trip_id === tripId &&
        (tripCategoryId === undefined || holder.trip_category_id === tripCategoryId),
    ),
  );
}

/**
 * Every line that's in a trip, with the amounts every figure counts. Hidden rows are
 * left out. A row with nothing in a trip is dropped first, so a split that's stored
 * wrong stops nothing while it's in no trip. One that's in a trip stops that trip's
 * page, and the whole list, which works out every trip at once.
 */
export function tripLedger(
  rows: readonly StoredTripRow[],
  { accounts, categories, links, countries }: TripContext,
): TripLedgerRow[] {
  const inTrips = rows.filter((row) =>
    holdersOf(row).some(({ trip_id }) => trip_id !== null),
  );
  const holders = new Map(
    inTrips.flatMap((row) =>
      holdersOf(row).map((holder): [string, Holder] => [holder.id, holder]),
    ),
  );
  const shown = shownCountries(countries);

  return toLedger(inTrips, accounts, categories, links).flatMap((line) => {
    const holder = holders.get(lineIdOf(line));
    if (holder === undefined || holder.trip_id === null) return [];
    return [
      {
        ...line,
        hidden: false,
        tripId: holder.trip_id,
        tripCategoryId: holder.trip_category_id,
        onShownAccount: shown.includes(line.country),
      },
    ];
  });
}
