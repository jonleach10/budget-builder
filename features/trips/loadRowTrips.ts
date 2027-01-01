import type { SupabaseClient } from "@supabase/supabase-js";
import { readList } from "@/features/budget/readScreens";
import { isStoredId } from "@/features/import/storedTransactions";
import type { Reporter } from "@/features/monitoring/reporter";
import type { Trip } from "@/features/splits/splitStore";
import { toRowTrip, tripChoices, type RowTrips } from "./rowTrip";
import { readTripCategories, readTrips } from "./tripStore";

/**
 * The trips Edit Row offers, and the one the row is in, all at once. "missing" for a
 * row that isn't there, and null if a read fails, which is reported.
 */
export async function loadRowTrips(
  client: SupabaseClient,
  id: string,
  report: Reporter,
): Promise<RowTrips | "missing" | null> {
  if (!isStoredId(id)) return "missing";
  try {
    const [[row], trips, categories] = await Promise.all([
      readList<Trip>(
        client.from("transactions").select("trip_id, trip_category_id").eq("id", id),
        "read-row",
      ),
      readTrips(client),
      readTripCategories(client),
    ]);
    if (row === undefined) return "missing";
    return { choices: tripChoices(trips, categories), trip: toRowTrip(row) };
  } catch (error) {
    report(error);
    return null;
  }
}
