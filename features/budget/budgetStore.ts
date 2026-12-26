import type { SupabaseClient } from "@supabase/supabase-js";
import type { Reporter } from "@/features/monitoring/reporter";
import { DatabaseError } from "@/lib/databaseError";
import type { BudgetStore, StoredAmount } from "./budgetChanges";

const PRIMARY_KEY = "user_id,month,country,category_id";

/**
 * Budget amounts through Supabase. Row-level security limits them to the owner,
 * and the schema fills in user_id. One month and country holds one row per
 * category, so a read here can't reach Supabase's page size. `report` hears about
 * each request that fails, by its name alone.
 */
export function budgetStore(client: SupabaseClient, report: Reporter): BudgetStore {
  return {
    async amounts(month, country) {
      const { data, error } = await client
        .from("budget_amounts")
        .select("category_id, amount_minor")
        .eq("month", month)
        .eq("country", country);
      if (error || data === null) {
        report(new DatabaseError("read-budget-amounts"));
        return null;
      }
      return data as StoredAmount[];
    },

    async save(rows) {
      const { error } = await client
        .from("budget_amounts")
        .upsert(rows, { onConflict: PRIMARY_KEY });
      if (error) {
        report(new DatabaseError("save-budget-amounts"));
        return "failed";
      }
      return "done";
    },

    async insertMissing(rows) {
      const { error } = await client
        .from("budget_amounts")
        .upsert(rows, { onConflict: PRIMARY_KEY, ignoreDuplicates: true });
      if (error) {
        report(new DatabaseError("copy-budget-amounts"));
        return "failed";
      }
      return "done";
    },
  };
}
