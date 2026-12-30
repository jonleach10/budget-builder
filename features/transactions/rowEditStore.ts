import type { SupabaseClient } from "@supabase/supabase-js";
import type { Reporter } from "@/features/monitoring/reporter";
import { changedRows } from "@/lib/actionResult";
import { DatabaseError, type DatabaseOperation } from "@/lib/databaseError";
import type { RowEditStore, RowState, RowWrite } from "./rowEdits";

const missingKey = (key: string) =>
  `insert or update on table "transactions" violates foreign key constraint "${key}"`;

/** What the database says when the chosen trip, or its category, was deleted. It holds no row data. */
const TRIP_GONE: readonly unknown[] = [
  missingKey("transactions_trip_fkey"),
  missingKey("transactions_trip_category_fkey"),
];

/** A trip that's gone is the owner's to put right, so a store that sees this doesn't report it. */
export function isTripGone(error: { message: string } | null): boolean {
  return error !== null && TRIP_GONE.includes(error.message);
}

function rowWrite(
  reply: { data: readonly unknown[] | null; error: { message: string } | null },
  report: Reporter,
): RowWrite {
  return isTripGone(reply.error)
    ? "trip-gone"
    : changedRows(reply, "change-row", report);
}

/**
 * Asks the writes to rows in review to give back the rows they changed, in these
 * columns (`id` among them), and keeps them in `rows`, so a caller needn't read
 * them again.
 */
export type WrittenRowsKept = { columns: string; rows: unknown[] };

/**
 * Stored rows through Supabase. Row-level security limits them to the owner.
 * `report` hears about each request that fails, by its name alone. With `kept`,
 * `updateInReview` gives back the rows it changed into it.
 */
export function rowEditStore(
  client: SupabaseClient,
  report: Reporter,
  kept?: WrittenRowsKept,
): RowEditStore {
  return {
    async read(id) {
      const { data, error } = await client
        .from("transactions")
        .select("type, category_id, transfer_pair_id, trip_id, trip_category_id")
        .eq("id", id);
      if (error || data === null) {
        report(new DatabaseError("read-row"));
        return null;
      }
      return data.length === 0 ? null : (data[0] as RowState);
    },

    async clearPair(pairId) {
      const { data, error } = await client
        .from("transactions")
        .update({
          type: null,
          category_id: null,
          category_source: null,
          transfer_pair_id: null,
        })
        .eq("transfer_pair_id", pairId)
        .select("id");
      return changedRows({ data, error }, "clear-transfer-pair", report);
    },

    async update(id, pairId, changes) {
      const row = client.from("transactions").update(changes).eq("id", id);
      const { data, error } = await (
        pairId === null
          ? row.is("transfer_pair_id", null)
          : row.eq("transfer_pair_id", pairId)
      ).select("id");
      return rowWrite({ data, error }, report);
    },

    async updateAsShown(id, shown, changes) {
      const row = client.from("transactions").update(changes).eq("id", id);
      const paired =
        shown.transfer_pair_id === null
          ? row.is("transfer_pair_id", null)
          : row.eq("transfer_pair_id", shown.transfer_pair_id);
      const typed =
        shown.type === null ? paired.is("type", null) : paired.eq("type", shown.type);
      const sorted =
        shown.category_id === null
          ? typed.is("category_id", null)
          : typed.eq("category_id", shown.category_id);
      // Any trip will do when the edit doesn't name one.
      const inTrip =
        shown.trip_id === undefined
          ? sorted
          : shown.trip_id === null
            ? sorted.is("trip_id", null)
            : sorted.eq("trip_id", shown.trip_id);
      const { data, error } = await inTrip.select("id");
      return rowWrite({ data, error }, report);
    },

    /**
     * A row in review isn't hidden, as in needsReview, and has no category,
     * because a deleted one is set to null. Both kinds at once is one update
     * with either type, so it can't change a row twice.
     */
    async updateInReview(ids, kinds, changes) {
      if (kinds.length === 0) return [];
      const rows = client
        .from("transactions")
        .update(changes)
        .in("id", [...ids])
        .eq("hidden", false)
        .is("category_id", null)
        .is("transfer_pair_id", null);
      const reply = await (
        kinds.includes(null) && kinds.includes("spending")
          ? rows.or("type.is.null,type.eq.spending")
          : kinds.includes(null)
            ? rows.is("type", null)
            : rows.eq("type", "spending")
      ).select(kept?.columns ?? "id");
      const written = idsOf(reply as IdsReply, "change-review-rows", report);
      if (kept !== undefined && written !== "failed") {
        kept.rows.push(...(reply.data as unknown[]));
      }
      return written;
    },

    /** The trigger on `category_id` clears `category_source` with it. */
    async undoSort(ids, wrote, back) {
      const rows = client
        .from("transactions")
        .update({ type: back, category_id: null })
        .in("id", [...ids])
        .eq("hidden", false)
        .is("transfer_pair_id", null)
        .eq("type", wrote.type);
      return idsOf(
        await (wrote.categoryId === null
          ? rows.is("category_id", null)
          : rows.eq("category_id", wrote.categoryId).eq("category_source", "rule")
        ).select("id"),
        "undo-rule-sort",
        report,
      );
    },
  };
}

type IdsReply = { data: { id: string }[] | null; error: unknown };

function idsOf(
  { data, error }: IdsReply,
  operation: DatabaseOperation,
  report: Reporter,
): string[] | "failed" {
  if (error || data === null) {
    report(new DatabaseError(operation));
    return "failed";
  }
  return data.map(({ id }) => id);
}
