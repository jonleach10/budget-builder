import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { Reporter } from "@/features/monitoring/reporter";
import { changedRows, type WriteResult } from "@/lib/actionResult";
import { DatabaseError } from "@/lib/databaseError";
import { readAllRows, type CountOption, type RowQuery } from "@/lib/readAllRows";
import type { TripCategoryRecord, TripRecord } from "./tripsList";

type StoredTripCategory = {
  id: string;
  trip_id: string;
  name: string;
  position: number;
  planned_minor: number | null;
};

/** Every trip. Throws `ReadRowsError` if the read fails. */
export function readTrips(client: SupabaseClient): Promise<TripRecord[]> {
  return readAllRows(
    (options: CountOption) =>
      client.from("trips").select("id, name", options) as unknown as RowQuery<TripRecord>,
    ["id"],
    { operation: "read-trips" },
  );
}

/** Every trip's categories, or one trip's. Throws `ReadRowsError` if the read fails. */
export async function readTripCategories(
  client: SupabaseClient,
  tripId?: string,
): Promise<TripCategoryRecord[]> {
  const rows = await readAllRows(
    (options: CountOption) => {
      const query = client
        .from("trip_categories")
        .select("id, trip_id, name, position, planned_minor", options);
      return (tripId === undefined
        ? query
        : query.eq("trip_id", tripId)) as unknown as RowQuery<StoredTripCategory>;
    },
    ["id"],
    { operation: "read-trip-categories" },
  );
  return rows.map(({ id, trip_id, name, position, planned_minor }) => ({
    id,
    tripId: trip_id,
    name,
    position,
    plannedMinor: planned_minor,
  }));
}

/** Rows with something in a trip, or in one of its categories. */
type TripScope = { tripId: string; tripCategoryId?: string };

type NameWrite = WriteResult | "duplicate";

/** The parts of the database the trip actions need, so tests can pass a fake. */
export type TripStore = {
  /** Null means the read failed, which is different from having none. */
  trips(): Promise<readonly TripRecord[] | null>;
  categories(tripId: string): Promise<readonly TripCategoryRecord[] | null>;
  /**
   * How many bank rows have something in it, hidden ones too, and a split row once.
   * Null means a read failed.
   */
  transactionsIn(scope: TripScope): Promise<number | null>;
  addTrip(name: string): Promise<{ id: string } | "duplicate" | "failed">;
  renameTrip(id: string, name: string): Promise<NameWrite>;
  removeTrip(id: string): Promise<WriteResult>;
  /** "missing" means the trip is gone. */
  addCategory(category: Omit<TripCategoryRecord, "id">): Promise<NameWrite>;
  updateCategory(
    id: string,
    changes: Partial<Pick<TripCategoryRecord, "name" | "position" | "plannedMinor">>,
  ): Promise<NameWrite>;
  removeCategory(id: string): Promise<WriteResult>;
};

const UNIQUE_VIOLATION = "23505";
const FOREIGN_KEY_VIOLATION = "23503";

const isDuplicate = (error: PostgrestError | null) => error?.code === UNIQUE_VIOLATION;

/** A split row is in no trip itself, so no row is counted by both reads. */
async function countTransactions(
  client: SupabaseClient,
  { tripId, tripCategoryId }: TripScope,
): Promise<number> {
  const operation = "read-trip-rows";
  const rowsIn = (options: CountOption) => {
    const query = client.from("transactions").select("id", options).eq("trip_id", tripId);
    return (tripCategoryId === undefined
      ? query
      : query.eq("trip_category_id", tripCategoryId)) as unknown as RowQuery<{ id: string }>;
  };
  const partsIn = (options: CountOption) => {
    const query = client
      .from("transaction_parts")
      .select("id, transaction_id", options)
      .eq("trip_id", tripId);
    return (tripCategoryId === undefined
      ? query
      : query.eq("trip_category_id", tripCategoryId)) as unknown as RowQuery<{
      id: string;
      transaction_id: string;
    }>;
  };
  const [rows, parts] = await Promise.all([
    readAllRows(rowsIn, ["id"], { operation }),
    readAllRows(partsIn, ["id"], { operation }),
  ]);
  return rows.length + new Set(parts.map(({ transaction_id }) => transaction_id)).size;
}

type StoredChanges = { name?: string; position?: number; planned_minor?: number | null };

function toStored({
  name,
  position,
  plannedMinor,
}: Parameters<TripStore["updateCategory"]>[1]): StoredChanges {
  return {
    ...(name === undefined ? {} : { name }),
    ...(position === undefined ? {} : { position }),
    ...(plannedMinor === undefined ? {} : { planned_minor: plannedMinor }),
  };
}

function tripWrites(
  client: SupabaseClient,
  report: Reporter,
): Pick<TripStore, "addTrip" | "renameTrip" | "removeTrip"> {
  return {
    async addTrip(name) {
      const { data, error } = await client.from("trips").insert({ name }).select("id").single();
      if (isDuplicate(error)) return "duplicate";
      if (error || data === null) {
        report(new DatabaseError("add-trip"));
        return "failed";
      }
      return { id: data.id as string };
    },

    async renameTrip(id, name) {
      const { data, error } = await client
        .from("trips")
        .update({ name })
        .eq("id", id)
        .select("id");
      return isDuplicate(error) ? "duplicate" : changedRows({ data, error }, "change-trip", report);
    },

    /** Its rows stay. The foreign keys take them, and a split row's parts, out of it. */
    async removeTrip(id) {
      const { data, error } = await client.from("trips").delete().eq("id", id).select("id");
      return changedRows({ data, error }, "delete-trip", report);
    },
  };
}

function categoryWrites(
  client: SupabaseClient,
  report: Reporter,
): Pick<TripStore, "addCategory" | "updateCategory" | "removeCategory"> {
  return {
    async addCategory({ tripId, name, position, plannedMinor }) {
      const { error } = await client
        .from("trip_categories")
        .insert({ trip_id: tripId, name, position, planned_minor: plannedMinor });
      if (error === null) return "done";
      if (isDuplicate(error)) return "duplicate";
      if (error.code === FOREIGN_KEY_VIOLATION) return "missing";
      report(new DatabaseError("add-trip-category"));
      return "failed";
    },

    async updateCategory(id, changes) {
      const { data, error } = await client
        .from("trip_categories")
        .update(toStored(changes))
        .eq("id", id)
        .select("id");
      return isDuplicate(error)
        ? "duplicate"
        : changedRows({ data, error }, "change-trip-category", report);
    },

    async removeCategory(id) {
      const { data, error } = await client
        .from("trip_categories")
        .delete()
        .eq("id", id)
        .select("id");
      return changedRows({ data, error }, "delete-trip-category", report);
    },
  };
}

/**
 * Trips through Supabase. Row-level security limits them to the owner. `report` hears
 * about each request that fails, by its name alone, but not about a repeated name.
 */
export function tripStore(client: SupabaseClient, report: Reporter): TripStore {
  async function orNull<Value>(read: Promise<Value>): Promise<Value | null> {
    try {
      return await read;
    } catch (error) {
      report(error);
      return null;
    }
  }

  return {
    trips: () => orNull(readTrips(client)),
    categories: (tripId) => orNull(readTripCategories(client, tripId)),
    transactionsIn: (scope) => orNull(countTransactions(client, scope)),
    ...tripWrites(client, report),
    ...categoryWrites(client, report),
  };
}
