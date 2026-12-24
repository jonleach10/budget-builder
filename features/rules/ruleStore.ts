import type { SupabaseClient } from "@supabase/supabase-js";
import { readAccounts, type CountriesRead } from "@/features/budget/loadScreens";
import { addMonths } from "@/features/budget/months";
import type { CategorySource } from "@/features/categorize/pastCategories";
import { reportFrom } from "@/features/monitoring/report";
import type { Reporter } from "@/features/monitoring/reporter";
import { loadCategories } from "@/features/settings/categoryStore";
import { shownAccounts } from "@/features/settings/shownCountries";
import { changedRows } from "@/lib/actionResult";
import { DatabaseError } from "@/lib/databaseError";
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

/** For the Rules screen's own reads. A store takes its caller's. */
const reportRules = reportFrom("/rules");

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

/** The values a row can have a category from, so a row with none isn't read. */
const SOURCES: readonly CategorySource[] = ["manual", "rule", "history", "bank-type"];

/** A counted row's account too, so rows on a hidden account can be left out. */
type StoredShareRow = ShareRow & { account_id: string };

/** The 12 months' Spending rows with a category, hidden ones left out. */
function readShareRows(
  client: SupabaseClient,
  currentMonth: string,
): Promise<StoredShareRow[]> {
  return readAllRows(
    (options: CountOption) =>
      client
        .from("transactions")
        .select("account_id, posted_on, type, category_source", options)
        .eq("hidden", false)
        .eq("type", "spending")
        .in("category_source", [...SOURCES])
        .gte("posted_on", `${addMonths(currentMonth, 1 - SHARE_MONTHS)}-01`)
        .lt(
          "posted_on",
          `${addMonths(currentMonth, 1)}-01`,
        ) as unknown as RowQuery<StoredShareRow>,
    ["id"],
    // A year of Spending rows often passes a page.
    { ...LONG_READ, operation: "read-share-rows" },
  );
}

/**
 * The share of the rows the other screens show: with US Only, rows on German
 * accounts are left out. It reads no amount, bank text or row ID. Null if the
 * rows or accounts can't be read, so the rules still show. A failed countries
 * read throws, as on every screen.
 */
async function readShare(
  client: SupabaseClient,
  currentMonth: string,
  countriesRead: CountriesRead,
): Promise<AutoShare | null> {
  try {
    const [countries, rows, accounts] = await Promise.all([
      countriesRead,
      readShareRows(client, currentMonth),
      readAccounts(client),
    ]);
    const shown = new Set(shownAccounts(accounts, countries).map(({ id }) => id));
    return autoShare(
      rows.filter(({ account_id }) => shown.has(account_id)),
      currentMonth,
    );
  } catch (error) {
    if (!(error instanceof ReadRowsError)) throw error;
    reportRules(error);
    return null;
  }
}

/**
 * Null means the rules or categories couldn't be read, so the screen doesn't
 * claim there are no rules. The share is null on its own when only it fails.
 */
export async function loadRulesScreen(
  client: SupabaseClient,
  currentMonth: string,
  countriesRead: CountriesRead,
): Promise<RulesScreenData | null> {
  const [rows, categories, share] = await Promise.all([
    ruleStore(client, reportRules).list(),
    loadCategories(client, reportRules),
    readShare(client, currentMonth, countriesRead),
  ]);
  if (rows === null || categories === null) return null;

  return rulesScreen(rows, categories, share);
}
