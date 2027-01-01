import type { SupabaseClient } from "@supabase/supabase-js";
import { readAllRows, type CountOption, type RowQuery } from "@/lib/readAllRows";
import type { SavingsRow } from "./balancesAt";

type StoredSavingsRow = {
  id: string;
  account_id: string;
  posted_on: string;
  amount_minor: number;
  base_amount_minor: number;
  balance_minor: number | null;
};

/**
 * Joining each row to its account lets the request pick the savings accounts by
 * itself, so it needn't wait for the accounts to be read. It names the foreign
 * key it goes by, so the read fails if the key ever changes.
 */
const COLUMNS =
  "id, account_id, posted_on, amount_minor, base_amount_minor, balance_minor, " +
  "account:accounts!transactions_user_id_account_id_fkey!inner(id)";

/**
 * Every row on the savings accounts, both banks'. Hidden and split rows are among
 * them, because the money moved whatever the owner made of the row. So are rows
 * after the month a screen shows, because a balance entered later is worked back
 * through them, and the entries come in the same round trip.
 */
export async function readSavingsRows(client: SupabaseClient): Promise<SavingsRow[]> {
  const rows = await readAllRows(
    (options: CountOption) =>
      client
        .from("transactions")
        .select(COLUMNS, options)
        .eq("account.is_savings", true) as unknown as RowQuery<StoredSavingsRow>,
    ["id"],
    { operation: "read-savings-rows" },
  );
  return rows.map((row) => ({
    accountId: row.account_id,
    postedOn: row.posted_on,
    amountMinor: row.amount_minor,
    baseMinor: row.base_amount_minor,
    balanceMinor: row.balance_minor,
  }));
}
