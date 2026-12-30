import type { SupabaseClient } from "@supabase/supabase-js";
import type { Reporter } from "@/features/monitoring/reporter";
import { DatabaseError } from "@/lib/databaseError";
import { PART_TRIP_COLUMNS, type StoredPart } from "./readParts";

/** A trip and one of its categories, as a row or a part holds them. */
export type Trip = { trip_id: string | null; trip_category_id: string | null };

/** A row as a save finds it, with its parts and their trips. */
export type SplitRow = Trip & {
  type: string | null;
  amount_minor: number;
  currency: string;
  parts: readonly (StoredPart & Trip)[];
};

/** A part as `set_split` takes it. Both trip fields are always there, so none is lost unseen. */
export type PartToStore = Trip & {
  amount_minor: number;
  type: string;
  category_id: string | null;
  note: string | null;
};

/** Why `set_split` refused, when there's more to say than to try again. */
export type SplitRefusal =
  | "row-gone"
  | "row-unfit"
  | "not-split"
  | "paid-back"
  | "doesnt-add-up"
  | "trips-changed"
  | "category-gone"
  | "trip-gone";

export type SplitStore = {
  read(id: string): Promise<SplitRow | "missing" | "failed">;
  /** Replaces every part, all or nothing. With none, the split is removed. */
  set(id: string, parts: readonly PartToStore[]): Promise<"done" | "failed" | SplitRefusal>;
};

const missingKey = (key: string) =>
  `insert or update on table "transaction_parts" violates foreign key constraint "${key}"`;

/** The function's own messages, and the foreign keys a deleted choice breaks. They hold no row data. */
const REFUSALS: ReadonlyMap<unknown, SplitRefusal> = new Map<unknown, SplitRefusal>([
  ["This session can't use that row.", "row-gone"],
  ["That row can't be split.", "row-unfit"],
  ["That row isn't split.", "not-split"],
  ["That row has a reimbursement linked.", "paid-back"],
  ["The parts don't add up to the row.", "doesnt-add-up"],
  ["A part has to name both its trip and its trip category, or neither.", "trips-changed"],
  [
    "The parts differ in trip or trip category, so each one has to name its own.",
    "trips-changed",
  ],
  [missingKey("parts_category_fkey"), "category-gone"],
  [missingKey("parts_trip_fkey"), "trip-gone"],
  [missingKey("parts_trip_category_fkey"), "trip-gone"],
]);

/**
 * Splits through Supabase. Row-level security limits them to the owner. `report`
 * hears about a request that failed, by its name alone, and not about a refusal
 * the owner can put right. A save always names both trip fields, so a refusal over
 * them is the app's own fault, and it's reported.
 */
export function splitStore(client: SupabaseClient, report: Reporter): SplitStore {
  return {
    async read(id) {
      const { data, error } = await client
        .from("transactions")
        .select(
          `type, amount_minor, currency, trip_id, trip_category_id, ${PART_TRIP_COLUMNS}`,
        )
        .eq("id", id);
      if (error || data === null) {
        report(new DatabaseError("read-row"));
        return "failed";
      }
      return data.length === 0 ? "missing" : (data[0] as unknown as SplitRow);
    },

    async set(id, parts) {
      const { error } = await client.rpc("set_split", {
        p_transaction_id: id,
        p_parts: parts,
      });
      if (!error) return "done";

      const refusal = REFUSALS.get(error.message);
      if (refusal === undefined || refusal === "trips-changed") {
        report(new DatabaseError("set-split"));
      }
      return refusal ?? "failed";
    },
  };
}
