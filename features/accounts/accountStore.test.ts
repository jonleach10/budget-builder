import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { accountStore, loadAccounts } from "./accountStore";

type Reply = { data?: unknown; error?: { code: string } | null };

/** Answers each table with a canned reply. The database tests cover real writes. */
function fakeClient(replies: Readonly<Record<string, Reply>>): SupabaseClient {
  function from(table: string) {
    const reply = { data: null, error: null, ...replies[table] };
    const builder = {
      select: () => builder,
      insert: () => builder,
      update: () => builder,
      eq: () => builder,
      single: () => builder,
      maybeSingle: () => builder,
      then: (resolve: (value: typeof reply) => unknown) => resolve(reply),
    };
    return builder;
  }
  return { from } as unknown as SupabaseClient;
}

const FAILED = { error: { code: "XX000" } };

describe("accountStore", () => {
  it("reads the countries setting", async () => {
    const client = fakeClient({ settings: { data: { countries: "us-only" } } });

    expect(await accountStore(client).countries()).toBe("us-only");
  });

  it("gives failed, not a guess, when the countries read fails", async () => {
    expect(await accountStore(fakeClient({ settings: FAILED })).countries()).toBe(
      "failed",
    );
  });

  it("gives null when the list read fails", async () => {
    expect(await accountStore(fakeClient({ accounts: FAILED })).list()).toBeNull();
  });

  it("tells a duplicate from another failed insert", async () => {
    const duplicate = fakeClient({ accounts: { error: { code: "23505" } } });
    const failed = fakeClient({ accounts: FAILED });
    const account = {
      name: "Checking",
      last_four: "1111",
      format: "chase-bank",
      currency: "USD",
      country: "US",
      is_savings: false,
    } as const;

    expect(await accountStore(duplicate).insert(account)).toBe("duplicate");
    expect(await accountStore(failed).insert(account)).toBe("failed");
  });

  it("lists accounts by name", async () => {
    const row = (id: string, name: string) => ({ id, name });
    const client = fakeClient({
      accounts: { data: [row("b", "Savings"), row("a", "Card"), row("c", "Checking")] },
    });

    expect((await loadAccounts(client))?.map(({ name }) => name)).toEqual([
      "Card",
      "Checking",
      "Savings",
    ]);
  });
});
