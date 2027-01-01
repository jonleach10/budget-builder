import type { SupabaseClient } from "@supabase/supabase-js";
import type { Country } from "@/features/budget/budget";
import { readAllRows, type CountOption, type RowQuery } from "@/lib/readAllRows";
import type { SavingsData, SavingsEntry } from "./balancesAt";
import { readSavingsRows } from "./readSavingsRows";

/** Savings accounts and the balances entered for them, through Supabase. Row-level security limits both to the owner. */

type StoredEntry = {
  id: string;
  account_id: string;
  balance_on: string;
  amount_minor: number;
};

/** An entry's currency isn't read, because the foreign key holds it to its account's. */
async function readSavingsEntries(client: SupabaseClient): Promise<SavingsEntry[]> {
  const entries = await readAllRows(
    (options: CountOption) =>
      client
        .from("savings_balances")
        .select("id, account_id, balance_on, amount_minor", options) as unknown as RowQuery<StoredEntry>,
    ["id"],
    { operation: "read-savings-balances" },
  );
  return entries.map((entry) => ({
    id: entry.id,
    accountId: entry.account_id,
    on: entry.balance_on,
    amountMinor: entry.amount_minor,
  }));
}

/** What every savings balance is worked out from, in one round trip. Throws `ReadRowsError` if a read fails. */
export async function readSavings(
  client: SupabaseClient,
): Promise<Pick<SavingsData, "rows" | "entries">> {
  const [rows, entries] = await Promise.all([
    readSavingsRows(client),
    readSavingsEntries(client),
  ]);
  return { rows, entries };
}

/** A savings account as Settings names it. */
export type NamedSavingsAccount = {
  id: string;
  name: string;
  last_four: string;
  country: Country;
  currency: string;
};

/** Throws `ReadRowsError` if the read fails. */
export function readSavingsAccounts(client: SupabaseClient): Promise<NamedSavingsAccount[]> {
  return readAllRows(
    (options: CountOption) =>
      client
        .from("accounts")
        .select("id, name, last_four, country, currency", options)
        .eq("is_savings", true) as unknown as RowQuery<NamedSavingsAccount>,
    ["id"],
    { operation: "read-accounts" },
  );
}
