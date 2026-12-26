import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { Reporter } from "@/features/monitoring/reporter";
import { changedRows } from "@/lib/actionResult";
import { DatabaseError } from "@/lib/databaseError";
import { inPositionOrder } from "@/lib/ordering";
import type { CategoryRow } from "./categories";
import type { CategoryStore } from "./categoryChanges";

const COUNT_ONLY = { count: "exact", head: true } as const;
const UNIQUE_VIOLATION = "23505";

function isDuplicate(error: PostgrestError | null): boolean {
  return error?.code === UNIQUE_VIOLATION;
}

/**
 * Categories through Supabase. Row-level security limits them to the owner.
 * `report` hears about each request that fails, by its name alone, but not about
 * a repeated name.
 */
export function categoryStore(client: SupabaseClient, report: Reporter): CategoryStore {
  return {
    async list() {
      const { data, error } = await client
        .from("categories")
        .select("id, name, position");
      if (error || data === null) {
        report(new DatabaseError("read-categories"));
        return null;
      }
      return data as CategoryRow[];
    },

    /**
     * Counts rather than reads, because transactions and budget amounts can
     * pass Supabase's page size. A suggestion counts as use, because deleting
     * the category would clear it. The id comes from a stored row, so it's safe
     * inside the filter text.
     */
    async usage(id) {
      const [transactions, splitParts, rules, budgetAmounts] = await Promise.all([
        client
          .from("transactions")
          .select("id", COUNT_ONLY)
          .or(`category_id.eq.${id},suggested_category_id.eq.${id}`),
        client.from("transaction_parts").select("id", COUNT_ONLY).eq("category_id", id),
        client.from("rules").select("id", COUNT_ONLY).eq("category_id", id),
        client
          .from("budget_amounts")
          .select("category_id", COUNT_ONLY)
          .eq("category_id", id),
      ]);

      if (
        transactions.count === null ||
        splitParts.count === null ||
        rules.count === null ||
        budgetAmounts.count === null
      ) {
        report(new DatabaseError("count-category-use"));
        return null;
      }
      return {
        transactions: transactions.count,
        splitParts: splitParts.count,
        rules: rules.count,
        budgetAmounts: budgetAmounts.count,
      };
    },

    async insert(category) {
      const { error } = await client.from("categories").insert(category);
      if (isDuplicate(error)) return "duplicate";
      if (error) {
        report(new DatabaseError("add-category"));
        return "failed";
      }
      return "done";
    },

    async update(id, changes) {
      const { data, error } = await client
        .from("categories")
        .update(changes)
        .eq("id", id)
        .select("id");
      if (isDuplicate(error)) return "duplicate";
      return changedRows({ data, error }, "change-category", report);
    },

    async remove(id) {
      const { data, error } = await client
        .from("categories")
        .delete()
        .eq("id", id)
        .select("id");
      return changedRows({ data, error }, "delete-category", report);
    },
  };
}

/** Null means the read failed, so a screen doesn't claim there are none. */
export async function loadCategories(
  client: SupabaseClient,
  report: Reporter,
): Promise<CategoryRow[] | null> {
  const rows = await categoryStore(client, report).list();
  return rows === null ? null : inPositionOrder(rows);
}
