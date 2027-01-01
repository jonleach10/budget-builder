import { PART_TRIP_COLUMNS } from "@/features/splits/readParts";
import type { StoredTripRow } from "./tripLedger";

/** Where a row and its parts are in trips. */
export const TRIP_COLUMNS = `trip_id, trip_category_id, ${PART_TRIP_COLUMNS}`;

/** What a trip's figures need, with none of a row's text. */
export const FIGURE_COLUMNS =
  "id, account_id, posted_on, amount_minor, currency, base_amount_minor, " +
  `base_currency, type, category_id, hidden, ${TRIP_COLUMNS}`;

export type FigureRow = Omit<StoredTripRow, "description" | "note">;

/** For a read that shows no row's text, such as the list's, so it's left empty. */
export function withoutText(row: FigureRow): StoredTripRow {
  return { ...row, description: "", note: null };
}
