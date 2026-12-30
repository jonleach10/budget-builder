import type { SupabaseClient } from "@supabase/supabase-js";
import type { Reporter } from "@/features/monitoring/reporter";
import type { Trip } from "@/features/splits/splitStore";
import { isTripGone } from "@/features/transactions/rowEditStore";
import { DatabaseError } from "@/lib/databaseError";
import type { RowQuery } from "@/lib/readAllRows";
import { readByIds } from "@/lib/readByIds";
import { toStoredTrip, type RowTrip } from "./rowTrip";

/** What says why a row wasn't added. */
export type RowNow = Trip & { id: string; type: string | null };

/** The parts of the database that adding rows to a trip needs, so tests can pass a fake. */
export type BulkTripStore = {
  /**
   * Puts rows in a trip in one write, only where a row is still in the trip `from`,
   * null for none, and isn't split. Gives the IDs of the rows it changed. "trip-gone"
   * is a trip or trip category that was deleted since it was chosen.
   */
  add(
    ids: readonly string[],
    from: string | null,
    trip: RowTrip,
  ): Promise<string[] | "trip-gone" | "failed">;
  /** Null means the read failed. */
  read(ids: readonly string[]): Promise<RowNow[] | null>;
};

/**
 * Through Supabase. Row-level security limits it to the owner's rows, and the foreign
 * keys to their trips. `report` hears about each request that fails, by its name alone.
 */
export function bulkTripStore(client: SupabaseClient, report: Reporter): BulkTripStore {
  return {
    async add(ids, from, trip) {
      const rows = client
        .from("transactions")
        .update(toStoredTrip(trip))
        .in("id", [...ids])
        // A row with no type isn't split, and a comparison with null would leave it out.
        .or("type.is.null,type.neq.split");
      const { data, error } = await (
        from === null ? rows.is("trip_id", null) : rows.eq("trip_id", from)
      ).select("id");
      if (isTripGone(error)) return "trip-gone";
      if (error || data === null) {
        report(new DatabaseError("add-trip-rows"));
        return "failed";
      }
      return data.map(({ id }) => id as string);
    },

    async read(ids) {
      try {
        return await readByIds<RowNow>(
          ids,
          (batch) =>
            client
              .from("transactions")
              .select("id, type, trip_id, trip_category_id")
              .in("id", batch) as unknown as RowQuery<RowNow>,
          "read-rows-by-id",
        );
      } catch (error) {
        report(error);
        return null;
      }
    },
  };
}
