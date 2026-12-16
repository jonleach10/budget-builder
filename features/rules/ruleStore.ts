import type { SupabaseClient } from "@supabase/supabase-js";
import { addMonths } from "@/features/budget/months";
import type { CategorySource } from "@/features/categorize/pastCategories";
import { loadCategories } from "@/features/settings/categoryStore";
import { changedRows } from "@/lib/actionResult";
import {
  LONG_READ,
  readAllRows,
  ReadRowsError,
  type CountOption,
  type RowQuery,
} from "@/lib/readAllRows";
import { autoShare, SHARE_MONTHS, type AutoShare, type ShareRow } from "./autoShare";
import type { RuleStore } from "./ruleChanges";
import { rulesScreen, type RulesScreenData, type RuleRow } from "./rules";

const COLUMNS = "id, match_on, value, position, type, category_id";

/** Rules through Supabase. Row-level security limits them to the owner. */
export function ruleStore(client: SupabaseClient): RuleStore {
  return {
    async list() {
      const { data, error } = await client.from("rules").select(COLUMNS);
      return error ? null : (data as RuleRow[]);
    },

    async insert(rule) {
      const { data, error } = await client
        .from("rules")
        .insert(rule)
        .select("id")
        .single();
      return error || data === null ? null : { id: (data as { id: string }).id };
    },

    async update(id, changes) {
      const { data, error } = await client
        .from("rules")
        .update(changes)
        .eq("id", id)
        .select("id");
      return changedRows(data, error);
    },

    async remove(id) {
      const { data, error } = await client
        .from("rules")
        .delete()
        .eq("id", id)
        .select("id");
      return changedRows(data, error);
    },
  };
}

/** The values a row can have a category from, so a row with none isn't read. */
const SOURCES: readonly CategorySource[] = ["manual", "rule", "history", "bank-type"];

/**
 * The 12 months' Spending rows with a category, hidden ones left out, as the
 * budget leaves them out. It reads no amount, bank text or row ID. Null if the
 * read fails, so the rules still show.
 */
async function readShare(
  client: SupabaseClient,
  currentMonth: string,
): Promise<AutoShare | null> {
  try {
    const rows = await readAllRows(
      (options: CountOption) =>
        client
          .from("transactions")
          .select("posted_on, type, category_source", options)
          .eq("hidden", false)
          .eq("type", "spending")
          .in("category_source", [...SOURCES])
          .gte("posted_on", `${addMonths(currentMonth, 1 - SHARE_MONTHS)}-01`)
          .lt(
            "posted_on",
            `${addMonths(currentMonth, 1)}-01`,
          ) as unknown as RowQuery<ShareRow>,
      ["id"],
      // A year of Spending rows often passes a page.
      LONG_READ,
    );
    return autoShare(rows, currentMonth);
  } catch (error) {
    if (error instanceof ReadRowsError) return null;
    throw error;
  }
}

/**
 * Null means the rules or categories couldn't be read, so the screen doesn't
 * claim there are no rules. The share is null on its own when only it fails.
 */
export async function loadRulesScreen(
  client: SupabaseClient,
  currentMonth: string,
): Promise<RulesScreenData | null> {
  const [rows, categories, share] = await Promise.all([
    ruleStore(client).list(),
    loadCategories(client),
    readShare(client, currentMonth),
  ]);
  if (rows === null || categories === null) return null;

  return rulesScreen(rows, categories, share);
}
