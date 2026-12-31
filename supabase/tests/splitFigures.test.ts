import type { PGlite } from "@electric-sql/pglite";
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { loadAccountScreen } from "@/features/accounts/loadAccountScreen";
import { loadBudgetViews, loadOverviewViews } from "@/features/budget/loadScreens";
import { editRowAction } from "@/features/transactions/actions";
import { loadTransactionsScreen } from "@/features/transactions/loadTransactions";
import type { RowEdit } from "@/features/transactions/rowEdits";
import type { TransactionLine } from "@/features/transactions/transactionsScreenData";
import { databaseClient } from "./databaseClient";
import { createTestDatabase, insertTransaction, OWNER } from "./harness";

/** Splits saved by the real function, read back over the real key, in the screens' figures. */

const app = vi.hoisted(() => ({ client: null as unknown as SupabaseClient }));

vi.mock("@/features/auth/requireSession", () => ({
  requireSession: async () => undefined,
  serverClient: async () => app.client,
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/features/monitoring/report", () => import("@/features/monitoring/__fixtures__/reportsByRoute"));

const id = (last: string) => `00000000-0000-4000-8000-0000000000${last}`;
const [BILL, SHOP, COFFEE] = [id("c1"), id("c2"), id("c3")];
const [GIRO, EDUCATION] = [id("a9"), id("a8")];
const OCTOBER = "2026-10";

let db: PGlite;

beforeAll(async () => {
  db = await createTestDatabase();
  await db.exec(`
    insert into public.accounts (id, user_id, name, last_four, format, currency, country)
      values ('${GIRO}', '${OWNER.id}', 'Girokonto', '3333', 'commerzbank', 'EUR', 'DE');
    insert into public.categories (id, user_id, name) values ('${EDUCATION}', '${OWNER.id}', 'Education')`);
}, 60_000);

/** Splits a row as the app will: both Spending parts named, and what's left Personal. */
async function split(row: string, books: number, food: number, personal: number): Promise<void> {
  const { error } = await app.client.rpc("set_split", {
    p_transaction_id: row,
    p_parts: [
      { amount_minor: books, type: "spending", category_id: EDUCATION, note: "Books" },
      { amount_minor: food, type: "spending", category_id: OWNER.categoryId, note: "Snacks" },
      { amount_minor: personal, type: "personal" },
    ],
  });
  expect(error).toBeNull();
}

/** A US bill, a coffee and a €30.00 shop saved as $32.51, all in October. The bill and the shop are split. */
beforeEach(async () => {
  const spending = { type: "'spending'", category_id: `'${OWNER.categoryId}'`, category_source: "'manual'" };
  await db.exec(`
    delete from public.transactions where user_id = '${OWNER.id}';
    ${insertTransaction(OWNER, "bill", {
      ...spending,
      id: `'${BILL}'`,
      description: "'SYNTHETIC BILL'",
      amount_minor: "-3796",
      base_amount_minor: "-3796",
    })};
    ${insertTransaction(OWNER, "shop", {
      ...spending,
      id: `'${SHOP}'`,
      account_id: `'${GIRO}'`,
      description: "'SYNTHETIC MARKT'",
      amount_minor: "-3000",
      currency: "'EUR'",
      base_amount_minor: "-3251",
      base_rate: "'1.0837'",
    })};
    ${insertTransaction(OWNER, "coffee", {
      ...spending,
      id: `'${COFFEE}'`,
      description: "'SYNTHETIC COFFEE'",
      amount_minor: "-650",
      base_amount_minor: "-650",
    })}`);
  app.client = databaseClient(db);
  await split(BILL, -2000, -1297, -499);
  await split(SHOP, -1000, -1000, -1000);
});

async function spent(view: "us" | "germany" | "combined" = "us"): Promise<string> {
  const screen = (await loadOverviewViews(OCTOBER, "2026-11")).screens[view];
  if (screen?.status !== "ready") throw new Error("Expected a ready screen.");
  return screen.spent;
}

async function lineOf(row: string): Promise<TransactionLine> {
  const screen = await loadTransactionsScreen(OCTOBER, "us-and-germany");
  const line = screen?.lines.find((one) => one.id === row);
  if (line === undefined) throw new Error("Expected the row.");
  return line;
}

describe("a split saved by set_split", () => {
  it("counts its Spending parts on Overview, in both currencies", async () => {
    // 20.00, 12.97 and the coffee's 6.50. The other 4.99 is Personal.
    expect(await spent("us")).toBe("$39.47");
    expect(await spent("germany")).toBe("€20.00");
    // The shop's two parts are 10.84 and 10.83 of its 32.51.
    expect(await spent("combined")).toBe("$61.14");
  });

  it("lists its parts on Budget, with the bank text under each name", async () => {
    const screen = (await loadBudgetViews(OCTOBER)).screens.us;
    if (screen?.status !== "ready") throw new Error("Expected a ready screen.");

    const rowsIn = (category: string) =>
      screen.lines
        .find(({ name }) => name === category)
        ?.transactions.map(({ title, bankText, amount }) => [title, bankText, amount]);
    expect(rowsIn("Education")).toEqual([["Books", "SYNTHETIC BILL", "-$20.00"]]);
    expect(rowsIn("Groceries")).toEqual(
      expect.arrayContaining([
        ["Snacks", "SYNTHETIC BILL", "-$12.97"],
        ["SYNTHETIC COFFEE", null, "-$6.50"],
      ]),
    );
  });

  it("is one visit on its account's page, with its Personal part in Personal", async () => {
    const period = { kind: "range", from: OCTOBER, to: OCTOBER } as const;
    const screen = await loadAccountScreen(OWNER.accountId, period, "2026-11-15", "us-and-germany");
    if (screen?.status !== "ready") throw new Error("Expected a ready screen.");

    expect(screen.personal).toBe("$4.99");
    expect(screen.merchants.lines.map(({ name, total, visits }) => [name, total, visits])).toEqual([
      ["SYNTHETIC BILL", "$32.97", "1"],
      ["SYNTHETIC COFFEE", "$6.50", "1"],
    ]);
  });

  it("is one line on Transactions, with its parts in the order they were saved", async () => {
    const line = await lineOf(SHOP);

    expect(line).toMatchObject({ typeLabel: "Split", amount: "-$32.51", original: "-€30.00" });
    expect(
      line.split?.parts.map(({ name, detail, amount, original }) => [name, detail, amount, original]),
    ).toEqual([
      ["Books", "Education", "-$10.84", "-€10.00"],
      ["Snacks", "Groceries", "-$10.83", "-€10.00"],
      [null, "Personal, not in the budget", "-$10.84", "-€10.00"],
    ]);
  });
});

describe("Edit Row on a split row", () => {
  const save = async (edit: RowEdit, shown = true) => {
    const line = await lineOf(BILL);
    return shown
      ? editRowAction(BILL, edit, { type: line.type, categoryId: line.categoryId, paired: line.paired })
      : editRowAction(BILL, edit);
  };

  it.each([true, false])("stores a label, and every part stays, with a shown row: %s", async (shown) => {
    expect(await save({ label: "October bill" }, shown)).toEqual({ ok: true });

    const line = await lineOf(BILL);
    expect([line.title, line.bankText]).toEqual(["October bill", "SYNTHETIC BILL"]);
    expect(line.split?.parts).toHaveLength(3);
    expect(await spent()).toBe("$39.47");
  });

  it("hides it with its parts from every total, and brings them back", async () => {
    expect(await save({ hidden: true })).toEqual({ ok: true });
    expect(await spent()).toBe("$6.50");
    expect((await lineOf(BILL)).split?.parts).toHaveLength(3);

    expect(await save({ hidden: false })).toEqual({ ok: true });
    expect(await spent()).toBe("$39.47");
  });

  it.each<[string, RowEdit, boolean]>([
    ["a type, on the row as shown", { type: "income" }, true],
    ["a category, on the row as shown", { categoryId: OWNER.categoryId }, true],
    ["a type, from a tab that doesn't say what it showed", { type: "spending" }, false],
  ])("refuses %s, and changes nothing", async (_name, edit, shown) => {
    const before = await lineOf(BILL);

    expect(await save({ ...edit, label: "Changed" }, shown)).toMatchObject({
      ok: false,
      message: expect.stringContaining("it's split into parts"),
    });
    expect(await lineOf(BILL)).toEqual(before);
  });

  it("refuses a category from a tab that still shows it as Spending", async () => {
    const stale = { type: "spending", categoryId: OWNER.categoryId, paired: false } as const;

    expect(await editRowAction(BILL, { categoryId: EDUCATION }, stale)).toMatchObject({
      ok: false,
      message: expect.stringContaining("it's split into parts"),
    });
    expect((await lineOf(BILL)).split?.parts).toHaveLength(3);
  });
});
