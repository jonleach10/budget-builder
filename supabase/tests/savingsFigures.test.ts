import type { PGlite } from "@electric-sql/pglite";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { loadOverviewViews } from "@/features/budget/loadScreens";
import { expectReports } from "@/features/monitoring/__fixtures__/expectReports";
import { takeReports } from "@/features/monitoring/__fixtures__/reportsByRoute";
import { readSavings, readSavingsAccounts } from "@/features/savings/savingsStore";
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

type Row = {
  on: string;
  minor: number;
  balance: number | null;
  hidden?: boolean;
  type?: "transfer" | "saved";
};

/** Text comes from the harness, and the fingerprint only has to be the row's own. */
function insertRow(user: TestUser, account: string, { on, minor, balance, hidden = false, type }: Row): string {
  const euro = account === GERMAN_SAVINGS;
  return insertTransaction(user, `${account}-${on}-${minor}`, {
    account_id: `'${account}'`,
    posted_on: `'${on}'`,
    amount_minor: String(minor),
    currency: euro ? "'EUR'" : "'USD'",
    base_amount_minor: String(euro ? Math.round(minor * 1.08) : minor),
    base_rate: euro ? "'1.08'" : "'1'",
    balance_minor: balance === null ? "null" : String(balance),
    hidden: String(hidden),
    type: type === undefined ? "null" : `'${type}'`,
  });
}

/** The day, the amount and its currency, as SQL. */
const insertEntry = (user: TestUser, account: string, balance: string) =>
  `insert into public.savings_balances (user_id, account_id, balance_on, amount_minor, currency)
    values ('${user.id}', '${account}', ${balance})`;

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
      // The checking side of the $100.00 on savings, and $300.00 into brokerage.
      insertRow(OWNER, OWNER.accountId, { on: "2026-10-31", minor: -10000, balance: null, type: "transfer" }),
      insertRow(OWNER, OWNER.accountId, { on: "2026-10-20", minor: -30000, balance: null, type: "saved" }),
      insertEntry(OWNER, GERMAN_SAVINGS, "'2026-10-01', 100000, 'EUR'"),
      insertEntry(OTHER, OTHERS_SAVINGS, "'2026-10-31', 888888, 'USD'"),
    ].join(";\n"),
  );
}, 60_000);

afterAll(() => db.close());

beforeEach(() => {
  session.client = databaseClient(db);
  takeReports();
});

type View = "us" | "germany" | "combined";

async function overview(month: string, view: View) {
  const screen = (await loadOverviewViews(month, "2026-11")).screens[view];
  if (screen?.status !== "ready") throw new Error("Expected a ready screen.");
  return screen;
}

const tile = async (month: string, view: View = "us") => (await overview(month, view)).savings;

describe("the savings reads", () => {
  it("give the owner's rows on savings accounts, hidden ones too, and no others", async () => {
    const { rows } = await readSavings(session.client);

    expect(rows).toHaveLength(6);
    expect(new Set(rows.map(({ accountId }) => accountId))).toEqual(
      new Set([SAVINGS, GERMAN_SAVINGS]),
    );
    expect(rows).toEqual(
      expect.arrayContaining([
        { accountId: SAVINGS, postedOn: "2026-09-30", amountMinor: 100, baseMinor: 100, balanceMinor: 50000 },
        { accountId: SAVINGS, postedOn: "2026-10-31", amountMinor: -2000, baseMinor: -2000, balanceMinor: 58000 },
        { accountId: GERMAN_SAVINGS, postedOn: "2026-10-15", amountMinor: 5000, baseMinor: 5400, balanceMinor: null },
      ]),
    );
  });

  it("give the balances the owner entered, and no one else's", async () => {
    const { entries } = await readSavings(session.client);

    expect(entries).toEqual([
      { id: expect.any(String), accountId: GERMAN_SAVINGS, on: "2026-10-01", amountMinor: 100000 },
    ]);
  });

  it("give the savings accounts with what Settings calls them", async () => {
    const accounts = await readSavingsAccounts(session.client);

    expect(accounts).toHaveLength(2);
    expect(accounts).toEqual(
      expect.arrayContaining([
        { id: SAVINGS, name: "Synthetic Savings", last_four: "4444", country: "US", currency: "USD" },
        { id: GERMAN_SAVINGS, name: "Synthetic Savings", last_four: "4444", country: "DE", currency: "EUR" },
      ]),
    );
  });

  it("give nothing to a session that hasn't passed MFA", async () => {
    const client = databaseClient(db, passwordOnly(OWNER));

    expect(await readSavings(client)).toEqual({ rows: [], entries: [] });
    expect(await readSavingsAccounts(client)).toEqual([]);
  });
});

describe("the savings balance on Overview", () => {
  it("is where the day's chain ends, at each month's end", async () => {
    expect(await tile("2026-10")).toMatchObject({ value: "$583.12", hint: "As of Oct 31" });
    expect(await tile("2026-11")).toMatchObject({ value: "$590.12", hint: "As of Nov 2" });
    expect(await tile("2026-09")).toMatchObject({ value: "$500.00", hint: "As of Sep 30" });
    expectReports(takeReports().reported, []);
  });

  it("is none before the first row", async () => {
    expect((await tile("2026-08")).hasBalance).toBe(false);
    expect((await tile("2026-08", "germany")).hasBalance).toBe(false);
  });

  it("comes from the entry for a bank that gives none, and adds up in Combined", async () => {
    expect(await tile("2026-10", "germany")).toMatchObject({
      value: "€1,050.00",
      hint: "As of Oct 15",
    });
    // At 1.08, the one saved rate.
    expect(await tile("2026-10", "combined")).toMatchObject({
      value: "$1,717.12",
      hint: "US as of Oct 31, Germany as of Oct 15",
    });
  });
});

describe("money saved on Overview", () => {
  it("is the Saved rows plus what the savings accounts gained, and counts a move once", async () => {
    // $300.00 into brokerage. Savings gained $100.00 from checking and $3.12, and $20.00 left on a hidden row.
    expect((await overview("2026-10", "us")).moneySaved).toBe("$383.12");
    expect((await overview("2026-10", "germany")).moneySaved).toBe("€50.00");
    // Germany's row at the $54.00 saved with it.
    expect((await overview("2026-10", "combined")).moneySaved).toBe("$437.12");
  });

  it("draws the same balances and Saved rows in the savings chart", async () => {
    const { savingsTrend } = await overview("2026-10", "us");

    expect(savingsTrend?.note).toBe(
      "Savings shows month-end balances from September 2026, the first month with one for every savings account. Brokerage shows money moved in since December 1, 2025, not market value.",
    );
    expect(savingsTrend?.layout.columns.slice(-4).map(({ description }) => description)).toEqual([
      "August 2026: savings no balance yet, brokerage $0.00",
      "September 2026: savings $500.00, brokerage $0.00",
      "October 2026: savings $583.12, brokerage +$300.00",
      "November 2026: savings $590.12, brokerage +$300.00",
    ]);
  });
});
