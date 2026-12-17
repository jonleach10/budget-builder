import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import { readCountries } from "@/features/settings/countries";
import { changedRows } from "@/lib/actionResult";
import type { AccountRow, AccountStore } from "./accountChanges";

const UNIQUE_VIOLATION = "23505";

const ACCOUNT_COLUMNS =
  "id, name, last_four, format, currency, country, is_savings";

function isDuplicate(error: PostgrestError | null): boolean {
  return error?.code === UNIQUE_VIOLATION;
}

/** Accounts through Supabase. Row-level security limits them to the owner. */
export function accountStore(client: SupabaseClient): AccountStore {
  return {
    async countries() {
      try {
        return await readCountries(client);
      } catch {
        return "failed";
      }
    },

    async list() {
      const { data, error } = await client
        .from("accounts")
        .select(ACCOUNT_COLUMNS);
      return error ? null : (data as AccountRow[]);
    },

    async insert(account) {
      const { data, error } = await client
        .from("accounts")
        .insert(account)
        .select("id")
        .single();
      if (isDuplicate(error)) return "duplicate";
      return error || data === null ? "failed" : { id: (data as { id: string }).id };
    },

    async rename(id, name) {
      const { data, error } = await client
        .from("accounts")
        .update({ name })
        .eq("id", id)
        .select("id");
      return changedRows(data, error);
    },
  };
}

function byName(a: AccountRow, b: AccountRow): number {
  return a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
}

/** By name, as the account picker lists them. Null means the read failed. */
export async function loadAccounts(
  client: SupabaseClient,
): Promise<AccountRow[] | null> {
  const rows = await accountStore(client).list();
  return rows === null ? null : [...rows].sort(byName);
}
