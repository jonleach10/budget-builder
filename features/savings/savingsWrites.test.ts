import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { expectReports } from "@/features/monitoring/__fixtures__/expectReports";
import { fakeReporter } from "@/features/monitoring/__fixtures__/fakeReporter";
import { recordingClient } from "@/lib/__fixtures__/recordingClient";
import { DUPLICATE, REFUSED, replyingClient } from "@/lib/__fixtures__/replyingClient";
import type { SavingsChangeStore } from "./savingsChanges";
import { savingsWrites } from "./savingsWrites";

/** What the database does with these is in supabase/tests/savingsChanges.test.ts. */

const BALANCE = { on: "2026-10-31", amountMinor: 985_000 };

function askWith(client: SupabaseClient, ask: (store: SavingsChangeStore) => Promise<unknown>) {
  const { report, reported } = fakeReporter();
  return { answer: ask(savingsWrites(client, report)), reported };
}

/** Answers the read of the account, and gives the insert this reply. */
function insertReplying(error: unknown): SupabaseClient {
  const account = { eq: () => account, then: (onDone: (reply: unknown) => unknown) =>
    Promise.resolve({ data: [{ currency: "EUR" }], error: null }).then(onDone) };
  return {
    from: (table: string) =>
      table === "accounts" ? { select: () => account } : { insert: async () => ({ error }) },
  } as unknown as SupabaseClient;
}

/**
 * Takes a change or a delete, and keeps what each puts in its address. It knows
 * `eq` alone, so a write that filters any other way fails its test.
 */
function filteringClient() {
  const filters: string[] = [];
  const request = {
    update: () => request,
    delete: () => request,
    select: () => request,
    eq(column: string, value: unknown) {
      filters.push(`${column}=eq.${String(value)}`);
      return request;
    },
    then: (onDone: (reply: unknown) => unknown) =>
      Promise.resolve({ data: [{ id: "e1" }], error: null }).then(onDone),
  };
  return { client: { from: () => request } as unknown as SupabaseClient, filters };
}

describe("savingsWrites", () => {
  it.each<[string, (store: SavingsChangeStore) => Promise<unknown>, string]>([
    ["reading an entry", (store) => store.entry("e1"), "read-savings-balances"],
    ["reading a day's entry", (store) => store.entryOn("acct-1", "2026-10-31"), "read-savings-balances"],
    ["reading the account of a new one", (store) => store.add("acct-1", BALANCE), "read-accounts"],
    ["changing an entry", (store) => store.change("e1", BALANCE), "change-savings-balance"],
    ["deleting an entry", (store) => store.remove("e1"), "delete-savings-balance"],
  ])("reports %s by name alone when it fails", async (_what, ask, code) => {
    const asked = askWith(replyingClient(REFUSED), ask);

    expect(await asked.answer).toBe("failed");
    expectReports(asked.reported, [code]);
  });

  it("reports a new entry that can't be stored by name alone", async () => {
    const asked = askWith(insertReplying(REFUSED.error), (store) => store.add("acct-1", BALANCE));

    expect(await asked.answer).toBe("failed");
    expectReports(asked.reported, ["add-savings-balance"]);
  });

  it("doesn't report a day that's taken, for a new entry or a changed one", async () => {
    const added = askWith(insertReplying(DUPLICATE.error), (store) => store.add("acct-1", BALANCE));
    const changed = askWith(replyingClient(DUPLICATE), (store) => store.change("e1", BALANCE));

    expect([await added.answer, await changed.answer]).toEqual(["taken", "taken"]);
    expectReports([...added.reported, ...changed.reported], []);
  });

  it("asks by IDs and the day alone, because Supabase logs a request's address", async () => {
    const { client, requests } = recordingClient({
      savings_balances: [{ id: "e1", account_id: "acct-1", balance_on: "2026-10-31", amount_minor: 985_000 }],
    });
    const { report } = fakeReporter();
    const store = savingsWrites(client, report);

    expect(await store.entry("e1")).toEqual({ id: "e1", ...BALANCE });
    expect(await store.entryOn("acct-1", "2026-10-31")).toEqual({ id: "e1", ...BALANCE });
    expect(await store.entryOn("acct-1", "2026-10-30")).toBeNull();
    expect(requests.map(({ filters }) => filters)).toEqual([
      ["id=eq.e1"],
      ["account_id=eq.acct-1", "balance_on=eq.2026-10-31"],
      ["account_id=eq.acct-1", "balance_on=eq.2026-10-30"],
    ]);
  });

  it("changes and deletes by the entry's ID alone, for the same reason", async () => {
    const { client, filters } = filteringClient();
    const store = savingsWrites(client, fakeReporter().report);

    expect(await store.change("e1", BALANCE)).toBe("done");
    expect(await store.remove("e2")).toBe("done");
    expect(filters).toEqual(["id=eq.e1", "id=eq.e2"]);
  });
});
