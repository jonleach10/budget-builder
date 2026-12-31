import type { RowTrip, TripChoice } from "@/features/trips/rowTrip";
import type { ShopHistory } from "./pastBills";

/** What the Split form knows of trips, read as it opens. */
export type PartTrips = {
  /** Every trip that can be chosen. */
  choices: readonly TripChoice[];
  /** The trip of each stored part, by its ID. A part in none is left out. */
  stored: Readonly<Record<string, RowTrip>>;
  /** What a new part gets while nobody chooses one. */
  forNew: RowTrip | null;
};

/** What the form reads as it opens: the shop's bills, and the trips. They're null when only they can't be read. */
export type SplitReads = ShopHistory & { trips: PartTrips | null };

/** The trip the form shows for a part. Once the trips are read, a save sends it for every part. */
export function shownTrip(
  { storedId, chosenTrip }: { storedId: string | null; chosenTrip?: RowTrip | null },
  trips: PartTrips | null,
): RowTrip | null {
  if (chosenTrip !== undefined) return chosenTrip;
  if (trips === null) return null;
  return storedId === null ? trips.forNew : (trips.stored[storedId] ?? null);
}

/**
 * Whether the row ends up in no trip though a part is in one, once its split is
 * removed. `set_split` leaves it only a trip that all its parts share.
 */
export function removalLeavesTrips({ stored, forNew }: PartTrips): boolean {
  return Object.keys(stored).length > 0 && forNew === null;
}
