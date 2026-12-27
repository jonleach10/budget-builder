import type { Trip } from "@/features/splits/splitStore";
import { isStoredId } from "@/features/import/storedTransactions";
import { inPositionOrder } from "@/lib/ordering";
import type { TripCategoryRecord, TripRecord } from "./tripsList";

/** The trip a row or a part is in, with one of its categories or none. Null stands for no trip. */
export type RowTrip = { tripId: string; tripCategoryId: string | null };

/** A trip the owner can choose, with its categories in their order. */
export type TripChoice = {
  id: string;
  name: string;
  categories: { id: string; name: string }[];
};

/** What Edit Row reads of trips as it opens. */
export type RowTrips = {
  choices: readonly TripChoice[];
  /** The one the row is in. */
  trip: RowTrip | null;
  /** The form has sent another trip since, so the row may not be in that one any more. */
  mayHaveLeft?: boolean;
};

/** The same while it's read, and when it can't be. */
export type RowTripsRead = RowTrips | "loading" | "failed";

export function toRowTrip({ trip_id, trip_category_id }: Partial<Trip>): RowTrip | null {
  return trip_id == null
    ? null
    : { tripId: trip_id, tripCategoryId: trip_category_id ?? null };
}

/** Both columns every time, so no write can leave one of the old trip's behind. */
export function toStoredTrip(trip: RowTrip | null): Trip {
  return { trip_id: trip?.tripId ?? null, trip_category_id: trip?.tripCategoryId ?? null };
}

/** Whether something a server action was sent can be a row's trip, or none. */
export function isRowTrip(trip: unknown): trip is RowTrip | null {
  if (trip === null) return true;
  if (typeof trip !== "object") return false;
  const { tripId, tripCategoryId } = trip as Record<string, unknown>;
  return isStoredId(tripId) && (tripCategoryId === null || isStoredId(tripCategoryId));
}

export function isSameTrip(a: RowTrip | null, b: RowTrip | null): boolean {
  return a?.tripId === b?.tripId && a?.tripCategoryId === b?.tripCategoryId;
}

/**
 * The trip all of them share, or none. Its category only when they share that too.
 * `set_split` leaves this one on a row when its split is removed.
 */
export function sharedTrip(trips: readonly (RowTrip | null)[]): RowTrip | null {
  const [first = null] = trips;
  if (first === null || trips.some((trip) => trip?.tripId !== first.tripId)) return null;
  return trips.every((trip) => isSameTrip(trip, first))
    ? first
    : { ...first, tripCategoryId: null };
}

/** Every trip by name, with its own categories. */
export function tripChoices(
  trips: readonly TripRecord[],
  categories: readonly TripCategoryRecord[],
): TripChoice[] {
  return trips
    .map((trip) => ({
      id: trip.id,
      name: trip.name,
      categories: inPositionOrder(categories.filter(({ tripId }) => tripId === trip.id)).map(
        ({ id, name }) => ({ id, name }),
      ),
    }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}
