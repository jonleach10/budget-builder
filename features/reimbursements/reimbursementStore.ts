import type { SupabaseClient } from "@supabase/supabase-js";
import type { Reporter } from "@/features/monitoring/reporter";
import { DatabaseError } from "@/lib/databaseError";
import type { LinkPart } from "./countedAmounts";

/** Why `set_reimbursement` refused, when the owner can put it right. */
export type Refusal = "parts-too-large" | "payment-changed" | "row-unfit" | "row-split";

export type ReimbursementStore = {
  /** Makes the row a reimbursement and replaces its links, all or nothing. */
  set(id: string, links: readonly LinkPart[]): Promise<"done" | "failed" | Refusal>;
};

/** The function's own messages, and the split check's, which hold no row data. */
const REFUSALS: ReadonlyMap<unknown, Refusal> = new Map<unknown, Refusal>([
  ["The parts add up to more than the reimbursement.", "parts-too-large"],
  ["The parts add up to more than a payment.", "parts-too-large"],
  ["This session can't use a payment on the list.", "payment-changed"],
  ["A link names a row that isn't a payment it can cover.", "payment-changed"],
  ["That row can't be a reimbursement.", "row-unfit"],
  ["Only a split row can have parts.", "row-split"],
]);

/**
 * Reimbursements through Supabase. Row-level security limits them to the owner.
 * `report` hears about a request that failed, by its name alone, and not about a
 * refusal the owner can put right.
 */
export function reimbursementStore(
  client: SupabaseClient,
  report: Reporter,
): ReimbursementStore {
  return {
    async set(id, links) {
      const { error } = await client.rpc("set_reimbursement", {
        p_reimbursement_id: id,
        p_links: links.map(({ paymentId, amountMinor, countedMinor }) => ({
          payment_id: paymentId,
          amount_minor: amountMinor,
          counted_minor: countedMinor,
        })),
      });
      if (!error) return "done";

      const refusal = REFUSALS.get(error.message);
      if (refusal !== undefined) return refusal;
      report(new DatabaseError("set-reimbursement"));
      return "failed";
    },
  };
}
