import type { RowTrip, TripChoice } from "./rowTrip";

/** Adding several rows to a trip at once, from Transactions. */

/** Far more than anyone selects by hand, so it only stops a request that no screen sends. */
export const ROW_LIMIT = 500;

/** A row, with the trip it was in when the dialog read it. */
export type RowInTrip = { id: string; trip: RowTrip | null };

/** What the dialog reads as it opens. */
export type RowsForTrip = {
  choices: readonly TripChoice[];
  /** The selected rows that can be added: on shown accounts, and not split. */
  rows: readonly RowInTrip[];
  /** What a trip adds up for these rows in USD minor units, and how many of them count. */
  counted: { minor: number; rows: number };
};

/** How many of the rows weren't added, by why. */
export type LeftRows = { moved: number; split: number; missing: number };

/** `changed` counts rows that were in the trip already and got the trip category selected. */
export type AddRowsResult =
  | ({ ok: true; added: number; changed: number; already: number } & LeftRows)
  | { ok: false; message: string };

/**
 * Whether a row is already where a save would put it. With no trip category chosen,
 * any one will do, so adding rows never takes a category off one that's in the trip.
 */
export function isThere(now: RowTrip | null, chosen: RowTrip): boolean {
  if (now === null || now.tripId !== chosen.tripId) return false;
  return chosen.tripCategoryId === null || now.tripCategoryId === chosen.tripCategoryId;
}
