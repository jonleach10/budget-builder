import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import { reportFrom } from "@/features/monitoring/report";
import type { Reporter } from "@/features/monitoring/reporter";
import { readCountries } from "@/features/settings/countries";
import { changedRows } from "@/lib/actionResult";
import { DatabaseError } from "@/lib/databaseError";
import type { AccountRow, AccountStore } from "./accountChanges";

const UNIQUE_VIOLATION = "23505";

const ACCOUNT_COLUMNS =
  "id, name, last_four, format, currency, country, is_savings";

function isDuplicate(error: PostgrestError | null): boolean {
  return error?.code === UNIQUE_VIOLATION;
}

/**
 * Accounts through Supabase. Row-level security limits them to the owner.
 * `report` hears about each request that fails, by its name alone, but not about
 * an account that's already there.
 */
export function accountStore(client: SupabaseClient, report: Reporter): AccountStore {
  return {
    async countries() {
      try {
        return await readCountries(client);
      } catch (error) {
        report(error);
        return "failed";
      }
    },

    async list() {
      const { data, error } = await client
        .from("accounts")
        .select(ACCOUNT_COLUMNS);
      if (error || data === null) {
        report(new DatabaseError("read-accounts"));
        return null;
      }
      return data as AccountRow[];
    },

    async insert(account) {
      const { data, error } = await client
        .from("accounts")
        .insert(account)
        .select("id")
        .single();
      if (isDuplicate(error)) return "duplicate";
      if (error || data === null) {
        report(new DatabaseError("add-account"));
        return "failed";
      }
      return { id: (data as { id: string }).id };
    },

    async rename(id, name) {
      const { data, error } = await client
        .from("accounts")
        .update({ name })
        .eq("id", id)
        .select("id");
      return changedRows({ data, error }, "rename-account", report);
    },
  };
}

function byName(a: AccountRow, b: AccountRow): number {
  return a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
}

/** By name, as the account picker lists them, for the setup step. Null means the read failed. */
export async function loadAccounts(
  client: SupabaseClient,
): Promise<AccountRow[] | null> {
  const rows = await accountStore(client, reportFrom("/setup/accounts")).list();
  return rows === null ? null : [...rows].sort(byName);
}
