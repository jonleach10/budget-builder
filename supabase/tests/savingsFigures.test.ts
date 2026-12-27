import type { PGlite } from "@electric-sql/pglite";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { loadOverviewViews } from "@/features/budget/loadScreens";
import { expectReports } from "@/features/monitoring/__fixtures__/expectReports";
import { takeReports } from "@/features/monitoring/__fixtures__/reportsByRoute";
import { readSavingsRows } from "@/features/savings/readSavingsRows";
import { databaseClient } from "./databaseClient";
import { createTestDatabase, insertTransaction, OTHER, OWNER, passwordOnly, type TestUser } from "./harness";

/** The savings balance read over the real key, columns and policies. */

const session = vi.hoisted(() => ({
  client: null as unknown as SupabaseClient,
}));

vi.mock("@/features/auth/requireSession", () => ({
  serverClient: async () => session.client,
}));
vi.mock("@/features/monitoring/report", () => import("@/features/monitoring/__fixtures__/reportsByRoute"));

const id = (last: string) => `00000000-0000-4000-8000-0000000000${last}`;
const [SAVINGS, GERMAN_SAVINGS, OTHERS_SAVINGS] = [id("d1"), id("d2"), id("d3")];

function insertAccount(user: TestUser, account: string, format: "chase-bank" | "commerzbank"): string {
  const place = format === "commerzbank" ? "'EUR', 'DE'" : "'USD', 'US'";
  return `insert into public.accounts (id, user_id, name, last_four, format, currency, country, is_savings)
    values ('${account}', '${user.id}', 'Synthetic Savings', '4444', '${format}', ${place}, true)`;
}

type Row = { on: string; minor: number; balance: number | null; hidden?: boolean };

/** Text comes from the harness, and the fingerprint only has to be the row's own. */
function insertRow(user: TestUser, account: string, { on, minor, balance, hidden = false }: Row): string {
  return insertTransaction(user, `${account}-${on}-${minor}`, {
    account_id: `'${account}'`,
    posted_on: `'${on}'`,
    amount_minor: String(minor),
    currency: account === GERMAN_SAVINGS ? "'EUR'" : "'USD'",
    base_amount_minor: String(minor),
    balance_minor: balance === null ? "null" : String(balance),
    hidden: String(hidden),
  });
}

let db: PGlite;

beforeAll(async () => {
  db = await createTestDatabase();
  await db.exec(
    [
      insertAccount(OWNER, SAVINGS, "chase-bank"),
      insertAccount(OWNER, GERMAN_SAVINGS, "commerzbank"),
      insertAccount(OTHER, OTHERS_SAVINGS, "chase-bank"),
      insertRow(OWNER, SAVINGS, { on: "2026-09-30", minor: 100, balance: 50000 }),
      // One chain, stored out of order, with a hidden row in the middle of it.
      insertRow(OWNER, SAVINGS, { on: "2026-10-31", minor: 312, balance: 58312 }),
      insertRow(OWNER, SAVINGS, { on: "2026-10-31", minor: 10000, balance: 60000 }),
      insertRow(OWNER, SAVINGS, { on: "2026-10-31", minor: -2000, balance: 58000, hidden: true }),
      insertRow(OWNER, SAVINGS, { on: "2026-11-02", minor: 700, balance: 59012 }),
      insertRow(OWNER, GERMAN_SAVINGS, { on: "2026-10-15", minor: 5000, balance: null }),
      insertRow(OTHER, OTHERS_SAVINGS, { on: "2026-10-31", minor: 1, balance: 999999 }),
      // A checking account's rows carry a balance too.
      insertRow(OWNER, OWNER.accountId, { on: "2026-10-31", minor: -100, balance: 777777 }),
    ].join(";\n"),
  );
}, 60_000);

afterAll(() => db.close());

beforeEach(() => {
  session.client = databaseClient(db);
  takeReports();
});

async function tile(month: string, view: "us" | "germany" = "us") {
  const screen = (await loadOverviewViews(month, "2026-11")).screens[view];
  if (screen?.status !== "ready") throw new Error("Expected a ready screen.");
  return screen.savings;
}

describe("the savings rows' read", () => {
  it("gives the owner's Chase savings rows up to the date, hidden ones too, and no others", async () => {
    const rows = await readSavingsRows(session.client, "2026-10-31");

    expect(rows).toHaveLength(4);
    expect(new Set(rows.map(({ accountId }) => accountId))).toEqual(new Set([SAVINGS]));
    expect(rows).toEqual(
      expect.arrayContaining([
        { accountId: SAVINGS, postedOn: "2026-09-30", amountMinor: 100, balanceMinor: 50000 },
        { accountId: SAVINGS, postedOn: "2026-10-31", amountMinor: -2000, balanceMinor: 58000 },
      ]),
    );
  });

  it("gives nothing to a session that hasn't passed MFA", async () => {
    const client = databaseClient(db, passwordOnly(OWNER));

    expect(await readSavingsRows(client, "2026-10-31")).toEqual([]);
  });
});

describe("the savings balance on Overview", () => {
  it("is where the day's chain ends, at each month's end", async () => {
    expect(await tile("2026-10")).toMatchObject({ value: "$583.12", hint: "As of Oct 31" });
    expect(await tile("2026-11")).toMatchObject({ value: "$590.12", hint: "As of Nov 2" });
    expect(await tile("2026-09")).toMatchObject({ value: "$500.00", hint: "As of Sep 30" });
    expectReports(takeReports().reported, []);
  });

  it("is none before the first row, and none for a bank that gives no balance", async () => {
    expect((await tile("2026-08")).hasBalance).toBe(false);
    expect((await tile("2026-10", "germany")).hasBalance).toBe(false);
  });
});
