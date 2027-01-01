import { shortDate } from "@/features/budget/months";
import { tripLedger, type StoredTripRow, type TripContext, type TripLedgerRow } from "./tripLedger";
import {
  dollars,
  HIDDEN_ACCOUNTS_IN_LIST,
  leftText,
  monthsText,
  rowsText,
  type LeftText,
} from "./tripTexts";
import { tripTotals, type TripCategory } from "./tripTotals";

/** A row of the trips table. */
export type TripRecord = { id: string; name: string };

/** A trip category, with the trip it belongs to. */
export type TripCategoryRecord = TripCategory & { tripId: string };

type TripLine = {
  id: string;
  name: string;
  /** Such as "4 rows", or that there are none. */
  rows: string;
  /** The months its rows are in, or null with no rows. */
  months: string | null;
  /** The day the newest row posted, in the last of those months. */
  newest: string | null;
  spent: string;
  /** Null without a planned amount. */
  planned: string | null;
  left: LeftText | null;
};

export type TripsList = {
  subtitle: string;
  /** Says that US Only leaves rows out, when it does. */
  notice: string | null;
  /** The trip with the newest row first, and the ones with no rows last. */
  trips: TripLine[];
};

export type TripsSource = TripContext & {
  trips: readonly TripRecord[];
  tripCategories: readonly TripCategoryRecord[];
  rows: readonly StoredTripRow[];
};

function newestIn(rows: readonly TripLedgerRow[]): string {
  return rows
    .filter(({ onShownAccount }) => onShownAccount)
    .reduce((newest, { postedOn }) => (postedOn > newest ? postedOn : newest), "");
}

function subtitleFor(trips: number): string {
  if (trips === 0) return "";
  return trips === 1 ? "1 trip." : `${trips.toLocaleString("en-US")} trips, newest row first.`;
}

export function buildTripsList({
  trips,
  tripCategories,
  rows,
  ...context
}: TripsSource): TripsList {
  const ledger = tripLedger(rows, context);
  const listed = trips.map((trip) => {
    const mine = ledger.filter(({ tripId }) => tripId === trip.id);
    const totals = tripTotals({
      rows: mine,
      categories: tripCategories.filter(({ tripId }) => tripId === trip.id),
    });
    return { trip, totals, newest: newestIn(mine) };
  });

  return {
    subtitle: subtitleFor(trips.length),
    notice: listed.some(({ totals }) => totals.onHiddenAccounts > 0)
      ? HIDDEN_ACCOUNTS_IN_LIST
      : null,
    // A trip with no rows has no date, which sorts after every other.
    trips: listed
      .sort((a, b) => b.newest.localeCompare(a.newest) || a.trip.name.localeCompare(b.trip.name))
      .map(({ trip, totals, newest }) => ({
        id: trip.id,
        name: trip.name,
        rows: totals.rows === 0 ? "No rows" : rowsText(totals.rows),
        months: monthsText(totals.byMonth.map(({ month }) => month)),
        newest: newest === "" ? null : shortDate(newest),
        spent: dollars(totals.total),
        planned: totals.planned === null ? null : dollars(totals.planned),
        left: leftText(totals.left),
      })),
  };
}
