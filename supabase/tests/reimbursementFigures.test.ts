import type { PGlite } from "@electric-sql/pglite";
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadBudgetViews, loadOverviewViews } from "@/features/budget/loadScreens";
import { expectReports } from "@/features/monitoring/__fixtures__/expectReports";
import { takeReports } from "@/features/monitoring/__fixtures__/reportsByRoute";
import { readReimbursementLinks } from "@/features/reimbursements/readLinks";
import { loadTransactionsScreen } from "@/features/transactions/loadTransactions";
import { databaseClient } from "./databaseClient";
import {
  createDatabaseBefore,
  createTestDatabase,
  insertTransaction,
  OWNER,
} from "./harness";

/** Links saved by the real function, read back over the real keys, in the screens' figures. */

const session = vi.hoisted(() => ({
  client: null as unknown as SupabaseClient,
}));

vi.mock("@/features/auth/requireSession", () => ({
  serverClient: async () => session.client,
}));
vi.mock("@/features/monitoring/report", () => import("@/features/monitoring/__fixtures__/reportsByRoute"));

const id = (last: string) => `00000000-0000-4000-8000-0000000000${last}`;
const [DINNER, HOTEL, FRIEND, GERMAN_ACCOUNT] = [id("c1"), id("c2"), id("d1"), id("a9")];

/** A US dinner and a German hotel in October, and $154.00 in on the US account in November. */
async function addRows(db: PGlite): Promise<void> {
  const spending = { type: "'spending'", category_id: `'${OWNER.categoryId}'` };
  await db.exec(`
    insert into public.accounts (id, user_id, name, last_four, format, currency, country)
      values ('${GERMAN_ACCOUNT}', '${OWNER.id}', 'Girokonto', '3333', 'commerzbank', 'EUR', 'DE');
    ${insertTransaction(OWNER, "dinner", {
      ...spending,
      id: `'${DINNER}'`,
      posted_on: "'2026-10-28'",
      amount_minor: "-20000",
      base_amount_minor: "-20000",
    })};
    ${insertTransaction(OWNER, "hotel", {
      ...spending,
      id: `'${HOTEL}'`,
      account_id: `'${GERMAN_ACCOUNT}'`,
      posted_on: "'2026-10-10'",
      amount_minor: "-10000",
      currency: "'EUR'",
      base_amount_minor: "-10800",
      base_rate: "'1.08'",
    })};
    ${insertTransaction(OWNER, "friend", {
      id: `'${FRIEND}'`,
      posted_on: "'2026-11-03'",
      amount_minor: "15400",
      base_amount_minor: "15400",
    })};
  `);
}

async function connect(): Promise<PGlite> {
  const db = await createTestDatabase();
  await addRows(db);
  session.client = databaseClient(db);
  return db;
}

/** $100.00 for the dinner, and $54.00 for half of the hotel. */
async function linkBoth(): Promise<void> {
  const { error } = await session.client.rpc("set_reimbursement", {
    p_reimbursement_id: FRIEND,
    p_links: [
      { payment_id: DINNER, amount_minor: 10000, counted_minor: 10000 },
      { payment_id: HOTEL, amount_minor: 5400, counted_minor: 5000 },
    ],
  });
  expect(error).toBeNull();
}

async function overview(month: string, view: "us" | "germany" | "combined" = "us") {
  const screen = (await loadOverviewViews(month, "2026-11")).screens[view];
  if (screen?.status !== "ready") throw new Error("Expected a ready screen.");
  return { spent: screen.spent, income: screen.income };
}

beforeEach(() => {
  takeReports();
});

describe("a reimbursement saved by set_reimbursement", { timeout: 30_000 }, () => {
  it("reads back with both rows, over the keys the schema has", async () => {
    await connect();
    await linkBoth();

    const reimbursement = {
      type: "reimbursement",
      hidden: false,
      postedOn: "2026-11-03",
      amount: { minor: 15400, currency: "USD" },
      base: { minor: 15400, currency: "USD" },
      baseRate: "1",
    };
    const links = await readReimbursementLinks(session.client);
    expect(links).toHaveLength(2);
    expect(links).toEqual(
      expect.arrayContaining([
        {
          reimbursementId: FRIEND,
          paymentId: DINNER,
          amountMinor: 10000,
          countedMinor: 10000,
          reimbursement,
          payment: {
            type: "spending",
            hidden: false,
            postedOn: "2026-10-28",
            amount: { minor: -20000, currency: "USD" },
            base: { minor: -20000, currency: "USD" },
            baseRate: "1",
          },
        },
        {
          reimbursementId: FRIEND,
          paymentId: HOTEL,
          amountMinor: 5400,
          countedMinor: 5000,
          reimbursement,
          payment: {
            type: "spending",
            hidden: false,
            postedOn: "2026-10-10",
            amount: { minor: -10000, currency: "EUR" },
            base: { minor: -10800, currency: "USD" },
            baseRate: "1.08",
          },
        },
      ]),
    );
  });

  it("comes off each payment's month, and leaves no income", async () => {
    await connect();
    await linkBoth();

    expect(await overview("2026-10")).toEqual({ spent: "$100.00", income: "$0.00" });
    expect(await overview("2026-10", "germany")).toEqual({ spent: "€50.00", income: "€0.00" });
    expect(await overview("2026-10", "combined")).toEqual({ spent: "$154.00", income: "$0.00" });
    expect(await overview("2026-11")).toEqual({ spent: "$0.00", income: "$0.00" });
  });

  it("names its payments on Transactions, and they name it", async () => {
    await connect();
    await linkBoth();
    const linksOn = async (month: string, countries: "us-only" | "us-and-germany") => {
      const screen = await loadTransactionsScreen(month, countries);
      if (screen === null) throw new Error("Expected a screen.");
      return new Map(screen.lines.map(({ id: row, links }) => [row, links] as const));
    };

    const october = await linksOn("2026-10", "us-and-germany");
    expect(october.get(DINNER)).toMatchObject({
      counted: "$100.00",
      paidBack: [{ detail: "Nov 3 · Checking", amount: "$100.00", original: null }],
    });
    expect(october.get(HOTEL)).toMatchObject({
      counted: "$54.00",
      paidBack: [{ detail: "Nov 3 · Checking", amount: "$54.00", original: "€50.00" }],
    });
    expect((await linksOn("2026-11", "us-and-germany")).get(FRIEND)).toMatchObject({
      paysBack: [
        { detail: "Oct 10 · Girokonto", amount: "-$108.00", original: "-€100.00", part: "Part $54.00" },
        { detail: "Oct 28 · Checking", amount: "-$200.00", part: "Part $100.00" },
      ],
      leftOver: null,
    });

    const usOnly = JSON.stringify((await linksOn("2026-11", "us-only")).get(FRIEND));
    expect(usOnly).toContain("Pays back a payment that isn't shown");
    expect(usOnly).not.toContain("Girokonto");
  });

  it("is income while no payment is chosen, or while its payment is hidden", async () => {
    const db = await connect();
    await session.client.rpc("set_reimbursement", { p_reimbursement_id: FRIEND, p_links: [] });
    expect((await overview("2026-11")).income).toBe("$154.00");

    await linkBoth();
    await db.exec(`update public.transactions set hidden = true where id = '${DINNER}'`);

    expect(await overview("2026-10")).toEqual({ spent: "$0.00", income: "$0.00" });
    expect((await overview("2026-11")).income).toBe("$100.00");
  });
});

describe("a database that's behind the app", { timeout: 30_000 }, () => {
  // The rows bring their parts with them, so without that table their read is the one that fails.
  it.each([
    ["the links table", "20261227100000_reimbursement_links.sql"],
    ["the table for a split row's parts", "20261227110000_transaction_parts.sql"],
  ])("shows no Overview, Budget or Transactions without %s, and says which read failed", async (_table, migration) => {
    const older = await createDatabaseBefore(migration);
    await older.exec(`insert into auth.users (id) values ('${OWNER.id}')`);
    session.client = databaseClient(older);

    const overviewViews = await loadOverviewViews("2026-10", "2026-11");
    const budgetViews = await loadBudgetViews("2026-10");

    const none = { us: null, germany: null, combined: null };
    expect([overviewViews.screens, budgetViews.screens]).toEqual([none, none]);
    expect(await loadTransactionsScreen("2026-10", "us-and-germany")).toBeNull();
    expectReports(takeReports().reported, ["read-month-rows", "read-month-rows", "read-month-rows"]);
  });
});
