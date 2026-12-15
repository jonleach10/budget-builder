import type { SupabaseClient } from "@supabase/supabase-js";
import { changedRows } from "@/lib/actionResult";
import type { RowEditStore, RowState } from "./rowEdits";

/**
 * Asks the writes to rows in review to give back the rows they changed, in these
 * columns (`id` among them), and keeps them in `rows`, so a caller needn't read
 * them again.
 */
export type WrittenRowsKept = { columns: string; rows: unknown[] };

/**
 * Stored rows through Supabase. Row-level security limits them to the owner.
 * With `kept`, `updateInReview` gives back the rows it changed into it.
 */
export function rowEditStore(
  client: SupabaseClient,
  kept?: WrittenRowsKept,
): RowEditStore {
  return {
    async read(id) {
      const { data, error } = await client
        .from("transactions")
        .select("type, category_id, transfer_pair_id")
        .eq("id", id);
      if (error || data === null || data.length === 0) return null;
      return data[0] as RowState;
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
      return changedRows(data, error);
    },

    async update(id, pairId, changes) {
      const row = client.from("transactions").update(changes).eq("id", id);
      const { data, error } = await (
        pairId === null
          ? row.is("transfer_pair_id", null)
          : row.eq("transfer_pair_id", pairId)
      ).select("id");
      return changedRows(data, error);
    },

    async updateAsShown(id, shown, changes) {
      const row = client.from("transactions").update(changes).eq("id", id);
      const paired =
        shown.transfer_pair_id === null
          ? row.is("transfer_pair_id", null)
          : row.eq("transfer_pair_id", shown.transfer_pair_id);
      const typed =
        shown.type === null ? paired.is("type", null) : paired.eq("type", shown.type);
      const { data, error } = await (
        shown.category_id === null
          ? typed.is("category_id", null)
          : typed.eq("category_id", shown.category_id)
      ).select("id");
      return changedRows(data, error);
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
      const written = idsOf(reply as { data: { id: string }[] | null; error: unknown });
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
      );
    },
  };
}

function idsOf({
  data,
  error,
}: {
  data: { id: string }[] | null;
  error: unknown;
}): string[] | "failed" {
  if (error || data === null) return "failed";
  return data.map(({ id }) => id);
}
