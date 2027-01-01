import type { SupabaseClient } from "@supabase/supabase-js";
import type { Reporter } from "@/features/monitoring/reporter";
import { changedRows } from "@/lib/actionResult";
import { DatabaseError } from "@/lib/databaseError";
import type { SavingsChangeStore, ShownEntry } from "./savingsChanges";

const UNIQUE_VIOLATION = "23505";
const FOREIGN_KEY_VIOLATION = "23503";

const COLUMNS = "id, balance_on, amount_minor";

type StoredEntry = { id: string; balance_on: string; amount_minor: number };

/**
 * Changes entered balances through Supabase. Row-level security limits them to the
 * owner. `report` hears about each request that fails, by its name alone. No amount
 * goes into a request's address, because Supabase logs those.
 */
export function savingsWrites(client: SupabaseClient, report: Reporter): SavingsChangeStore {
  function found({
    data,
    error,
  }: {
    data: readonly unknown[] | null;
    error: unknown;
  }): ShownEntry | null | "failed" {
    if (error || data === null) {
      report(new DatabaseError("read-savings-balances"));
      return "failed";
    }
    if (data.length === 0) return null;
    const { id, balance_on, amount_minor } = data[0] as StoredEntry;
    return { id, on: balance_on, amountMinor: amount_minor };
  }

  return {
    entry: async (id) =>
      found(await client.from("savings_balances").select(COLUMNS).eq("id", id)),

    entryOn: async (accountId, on) =>
      found(
        await client
          .from("savings_balances")
          .select(COLUMNS)
          .eq("account_id", accountId)
          .eq("balance_on", on),
      ),

    /** In the account's own currency, which the table holds it to. */
    async add(accountId, { on, amountMinor }) {
      const { data, error: unread } = await client
        .from("accounts")
        .select("currency")
        .eq("id", accountId)
        .eq("is_savings", true);
      if (unread || data === null) {
        report(new DatabaseError("read-accounts"));
        return "failed";
      }
      if (data.length === 0) return "missing";

      const { error } = await client.from("savings_balances").insert({
        account_id: accountId,
        balance_on: on,
        amount_minor: amountMinor,
        currency: data[0].currency as string,
      });
      if (error === null) return "done";
      if (error.code === UNIQUE_VIOLATION) return "taken";
      if (error.code === FOREIGN_KEY_VIOLATION) return "missing";
      report(new DatabaseError("add-savings-balance"));
      return "failed";
    },

    async change(id, { on, amountMinor }) {
      const { data, error } = await client
        .from("savings_balances")
        .update({ balance_on: on, amount_minor: amountMinor })
        .eq("id", id)
        .select("id");
      if (error?.code === UNIQUE_VIOLATION) return "taken";
      return changedRows({ data, error }, "change-savings-balance", report);
    },

    async remove(id) {
      const { data, error } = await client
        .from("savings_balances")
        .delete()
        .eq("id", id)
        .select("id");
      return changedRows({ data, error }, "delete-savings-balance", report);
    },
  };
}
