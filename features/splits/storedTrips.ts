import { sharedTrip, toRowTrip, type RowTrip, type TripChoice } from "@/features/trips/rowTrip";
import type { PartTrips } from "./partTrips";
import type { StoredPart } from "./readParts";
import type { Trip } from "./splitStore";

/** A stored row with its trip and its parts'. A split row is in none itself. */
export type TripHolder = Trip & {
  type: string | null;
  parts: readonly (StoredPart & Trip)[];
};

/**
 * What a new part gets: the row's own trip, or the one all its parts share. The form
 * shows it and sends it. A save made before the form knew the trips works it out here.
 */
export function tripForNewPart(row: TripHolder): RowTrip | null {
  return row.type === "split" ? sharedTrip(row.parts.map(toRowTrip)) : toRowTrip(row);
}

export function partTripsOf(row: TripHolder, choices: readonly TripChoice[]): PartTrips {
  const stored = row.parts.flatMap((part): [string, RowTrip][] => {
    const trip = toRowTrip(part);
    return trip === null ? [] : [[part.id, trip]];
  });
  return { choices, stored: Object.fromEntries(stored), forNew: tripForNewPart(row) };
}
