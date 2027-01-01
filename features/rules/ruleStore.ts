import type { SupabaseClient } from "@supabase/supabase-js";
import type { Reporter } from "@/features/monitoring/reporter";
import { changedRows } from "@/lib/actionResult";
import { DatabaseError } from "@/lib/databaseError";
import type { RuleStore } from "./ruleChanges";
import type { RuleRow } from "./rules";

const COLUMNS = "id, match_on, value, position, type, category_id";

/**
 * Rules through Supabase. Row-level security limits them to the owner. `report`
 * hears about each request that fails, by its name alone.
 */
export function ruleStore(client: SupabaseClient, report: Reporter): RuleStore {
  return {
    async list() {
      const { data, error } = await client.from("rules").select(COLUMNS);
      if (error || data === null) {
        report(new DatabaseError("read-rules"));
        return null;
      }
      return data as RuleRow[];
    },

    async insert(rule) {
      const { data, error } = await client
        .from("rules")
        .insert(rule)
        .select("id")
        .single();
      if (error || data === null) {
        report(new DatabaseError("add-rule"));
        return null;
      }
      return { id: (data as { id: string }).id };
    },

    async update(id, changes) {
      const { data, error } = await client
        .from("rules")
        .update(changes)
        .eq("id", id)
        .select("id");
      return changedRows({ data, error }, "change-rule", report);
    },

    async remove(id) {
      const { data, error } = await client
        .from("rules")
        .delete()
        .eq("id", id)
        .select("id");
      return changedRows({ data, error }, "delete-rule", report);
    },
  };
}
