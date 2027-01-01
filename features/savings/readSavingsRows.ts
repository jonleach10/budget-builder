import type { SupabaseClient } from "@supabase/supabase-js";
import type { StatementFormat } from "@/features/import/types";
import { readAllRows, type CountOption, type RowQuery } from "@/lib/readAllRows";
import type { SavingsRow } from "./balancesAt";

type StoredSavingsRow = {
  id: string;
  account_id: string;
  posted_on: string;
  amount_minor: number;
  balance_minor: number | null;
};

/** The one format whose statements carry a running balance. */
const WITH_BALANCES: StatementFormat = "chase-bank";

/**
 * Joining each row to its account lets the request pick the savings accounts by
 * itself, so it needn't wait for the accounts to be read. It names the foreign
 * key it goes by, so the read fails if the key ever changes.
 */
const COLUMNS =
  "id, account_id, posted_on, amount_minor, balance_minor, " +
  "account:accounts!transactions_user_id_account_id_fkey!inner(id)";

/**
 * The rows on savings accounts whose bank gives a balance, up to and on a date.
 * Hidden and split rows are among them, because the bank's balance counts them.
 */
export async function readSavingsRows(
  client: SupabaseClient,
  date: string,
): Promise<SavingsRow[]> {
  const rows = await readAllRows(
    (options: CountOption) =>
      client
        .from("transactions")
        .select(COLUMNS, options)
        .eq("account.is_savings", true)
        .eq("account.format", WITH_BALANCES)
        .lte("posted_on", date) as unknown as RowQuery<StoredSavingsRow>,
    ["id"],
    { operation: "read-savings-rows" },
  );
  return rows.map((row) => ({
    accountId: row.account_id,
    postedOn: row.posted_on,
    amountMinor: row.amount_minor,
    balanceMinor: row.balance_minor,
  }));
}
