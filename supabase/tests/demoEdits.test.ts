import type { PGlite } from "@electric-sql/pglite";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, expect, it } from "vitest";
import { copyMonth, saveBudget } from "@/features/budget/budgetChanges";
import { budgetStore } from "@/features/budget/budgetStore";
import { memoryClient } from "@/features/demo/memoryClient";
import { TABLE_NAMES, type MemoryTables, type Row, type TableName } from "@/features/demo/memoryTables";
import { startTables } from "@/features/demo/startDemo";
import { reimbursementStore } from "@/features/reimbursements/reimbursementStore";
import { saveReimbursement } from "@/features/reimbursements/saveReimbursement";
import { removeSplit, saveSplit } from "@/features/splits/saveSplit";
import { splitStore } from "@/features/splits/splitStore";
import { editRow } from "@/features/transactions/rowEdits";
import { rowEditStore } from "@/features/transactions/rowEditStore";
import { bulkTripStore } from "@/features/trips/bulkTripStore";
import { addRowsToTrip } from "@/features/trips/saveBulkTrip";
import { fillFromDemo } from "./demoRows";
import { databaseClient } from "./databaseClient";
import { createEmptyDatabase } from "./harness";

/**
 * The demo's saves go through the app's own functions, and end in arrays instead of in
 * Postgres. Each step here runs on both, and every table is compared after it, whether
 * the step was saved or refused.
 */

const TODAY = "2027-01-20";
const NOWHERE = "00000000-0000-4000-8000-00000000dead";

let db: PGlite;
let tables: MemoryTables;
let demo: SupabaseClient;
let real: SupabaseClient;

beforeAll(async () => {
  tables = await startTables(TODAY);
  db = await createEmptyDatabase();
  await fillFromDemo(db, tables);
  demo = memoryClient(tables);
  real = databaseClient(db);
}, 60_000);
afterAll(() => db.close());

/** A part gets a new ID of its own with each save, so the rest of it is what's compared. */
const comparable = (table: TableName, rows: readonly Row[]) =>
  rows
    .map((row) => JSON.stringify(table === "transaction_parts" ? { ...row, id: null } : row))
    .sort();

async function expectTheSame(step: string): Promise<void> {
  for (const table of TABLE_NAMES) {
    const held = tables.rows[table];
    if (held.length === 0) {
      const { rows } = await db.query(`select 1 from public.${table}`);
      expect(rows, `${step}: ${table}`).toEqual([]);
      continue;
    }
    const columns = Object.keys(held[0]);
    const { rows } = await db.query<{ row: Row }>(`select to_jsonb(stored) as row from public.${table} as stored`);
    const stored = rows.map(({ row }) => Object.fromEntries(columns.map((column) => [column, row[column]])));
    expect(comparable(table, held), `${step}: ${table}`).toEqual(comparable(table, stored));
  }
}

const ignore = () => {};

function saves(client: SupabaseClient) {
  const rows = rowEditStore(client, ignore);
  const splits = splitStore(client, ignore);
  return {
    budget: (amounts: Record<string, string>, month = "2027-01") =>
      saveBudget(budgetStore(client, ignore), { month, country: "US", amounts }),
    copy: (from: string, month: string) => copyMonth(budgetStore(client, ignore), { from, month, country: "US" }),
    insertMissing: async (category_id: string) => ({
      ok:
        (await budgetStore(client, ignore).insertMissing([
          { month: "2027-01", country: "US", category_id, amount_minor: 1 },
        ])) === "done",
    }),
    edit: (...args: Parameters<typeof editRow> extends [unknown, ...infer Rest] ? Rest : never) =>
      editRow(rows, ...args),
    /** What `edit` writes first when the screen says what it showed: nothing lands on a row that changed since. */
    asShown: async (...args: Parameters<typeof rows.updateAsShown>) => {
      const write = await rows.updateAsShown(...args);
      return { ok: write === "done", write };
    },
    reimburse: (id: string, links: { paymentId: string; amountMinor: number; countedMinor: number }[]) =>
      saveReimbursement({ rows, reimbursements: reimbursementStore(client, ignore) }, id, { links }),
    split: async (id: string, amounts: readonly number[], isNew = true) => {
      const stored = await splits.read(id);
      const shown = isNew || typeof stored !== "object" ? null : stored.parts.map((part) => part.id);
      return saveSplit(splits, id, {
        shown,
        parts: amounts.map((amountMinor, index) => ({
          storedId: null,
          amountMinor,
          type: "personal",
          categoryId: null,
          name: `Part ${index + 1}`,
        })) as never,
      });
    },
    /** Past the app's own check of the parts, so the function itself has to refuse. */
    splitUnchecked: async (id: string, amounts: readonly number[]) => {
      const parts = amounts.map((amount_minor) => ({ amount_minor, type: "personal" }));
      const { error } = await client.rpc("set_split", { p_transaction_id: id, p_parts: parts });
      return { ok: error === null, message: error?.message };
    },
    /** The function alone, for what the screens never send. */
    call: async (name: string, args: Row) => {
      const { error } = await client.rpc(name, args);
      return { ok: error === null, message: error?.message };
    },
    unsplit: async (id: string) => {
      const stored = await splits.read(id);
      return removeSplit(splits, id, typeof stored === "object" ? stored.parts.map((part) => part.id) : null);
    },
    toTrip: (ids: readonly string[], trip: { tripId: string; tripCategoryId: string | null }) =>
      addRowsToTrip(bulkTripStore(client, ignore), ids.map((id) => ({ id, trip: null })), trip),
  };
}

type Saves = ReturnType<typeof saves>;

it("saves, and refuses, what the database does, step by step", { timeout: 60_000 }, async () => {
  const idOf = (test: (row: Row) => boolean) => {
    const row = tables.rows.transactions.find(test);
    if (row === undefined) throw new Error("The sample data has no such row.");
    return row.id as string;
  };
  const category = (name: string) => tables.rows.categories.find((row) => row.name === name)?.id as string;
  const trip = tables.rows.trips[0].id as string;
  const tripCategory = tables.rows.trip_categories[1].id as string;

  const market = idOf((row) => row.description === "MAPLE STREET MARKET" && row.posted_on === maxDay("MAPLE STREET MARKET"));
  const noodles = idOf((row) => row.description === "LUCKY FORK NOODLES");
  const bakery = idOf((row) => row.currency === "EUR" && row.type === "spending");
  const pay = idOf((row) => row.type === "income" && row.currency === "USD");
  const income = idOf((row) => row.type === "income" && row.currency === "USD" && row.id !== pay);
  const paired = idOf((row) => row.transfer_pair_id !== null);
  const rents = tables.rows.transactions.filter((row) => String(row.description).startsWith("CEDAR COURT")).slice(0, 2).map(({ id }) => id as string);
  const unknown = idOf((row) => row.type === "spending" && row.category_id === null);
  const minorOf = (id: string) => Number(tables.rows.transactions.find((row) => row.id === id)?.amount_minor);
  const rateOf = (id: string) => Number(tables.rows.transactions.find((row) => row.id === id)?.base_rate);
  function maxDay(text: string) {
    return tables.rows.transactions
      .filter((row) => row.description === text)
      .map((row) => String(row.posted_on))
      .sort()
      .at(-1);
  }

  const inReview = { type: "spending", categoryId: null, paired: false, tripId: null } as const;

  const steps: [name: string, saved: boolean, run: (save: Saves) => Promise<{ ok: boolean }>][] = [
    ["a budget amount", true, (save) => save.budget({ [category("Dining")]: "275.50", [category("Gas")]: "" })],
    ["a budget for a month without one", true, (save) => save.copy("2027-01", "2027-02")],
    ["a copy into a month with amounts of its own", true, (save) => save.copy("2026-12", "2027-01")],
    ["an amount that another tab stored first", true, (save) => save.insertMissing(category("Dining"))],
    ["a bad budget amount", false, (save) => save.budget({ [category("Dining")]: "lots" })],
    ["a label", true, (save) => save.edit(market, { label: "Party snacks" })],
    ["a category", true, (save) => save.edit(unknown, { type: "spending", categoryId: category("Shopping") })],
    ["no category again", true, (save) => save.edit(unknown, { categoryId: null })],
    ["a category on the row as shown", true, (save) => save.edit(unknown, { categoryId: category("Shopping") }, inReview)],
    ["a write on a row that has a category by now", false, (save) => save.asShown(unknown, { type: "spending", category_id: null, transfer_pair_id: null }, { note: "Late" })],
    ["a category from a screen that is behind", true, (save) => save.edit(unknown, { categoryId: category("Health") }, inReview)],
    ["back to review from the row as shown", true, (save) => save.edit(unknown, { categoryId: null }, { ...inReview, categoryId: category("Health") })],
    ["a hidden row", true, (save) => save.edit(noodles, { hidden: true })],
    ["a split of a hidden row", false, (save) => save.split(noodles, [-100, minorOf(noodles) + 100])],
    ["a row shown again", true, (save) => save.edit(noodles, { hidden: false })],
    ["a pair broken by a new type", true, (save) => save.edit(paired, { type: "personal" })],
    ["rows in a trip", true, (save) => save.toTrip([market, noodles], { tripId: trip, tripCategoryId: tripCategory })],
    ["no trip category on the row as shown", true, (save) => save.edit(market, { trip: { tripId: trip, tripCategoryId: null } }, { ...inReview, categoryId: category("Groceries"), tripId: trip })],
    ["a write on a row that is in a trip by now", false, (save) => save.asShown(noodles, { type: "spending", category_id: category("Dining"), transfer_pair_id: null, trip_id: null }, { note: "Late" })],
    ["another trip from a screen that is behind", false, (save) => save.edit(noodles, { trip: { tripId: trip, tripCategoryId: null } }, { ...inReview, categoryId: category("Dining"), tripId: null })],
    ["a row out of its trip", true, (save) => save.edit(noodles, { trip: null })],
    ["a split", true, (save) => save.split(market, [-1_000, minorOf(market) + 1_000])],
    ["a split changed", true, (save) => save.split(market, [-2_000, -500, minorOf(market) + 2_500], false)],
    ["a split that doesn't add up", false, (save) => save.split(market, [-2_000, -1], false)],
    ["parts that don't add up, sent past the app's check", false, (save) => save.splitUnchecked(market, [-2_000, -1])],
    ["a single part, sent past the app's check", false, (save) => save.splitUnchecked(market, [minorOf(market)])],
    ["a split gone", true, (save) => save.unsplit(market)],
    ["money back in one currency", true, (save) => save.reimburse(pay, [{ paymentId: noodles, amountMinor: 1_000, countedMinor: 1_000 }])],
    ["a split of a payment that was paid back", false, (save) => save.split(noodles, [-100, minorOf(noodles) + 100])],
    ["more back than was paid", false, (save) => save.reimburse(pay, [{ paymentId: noodles, amountMinor: 90_000, countedMinor: 90_000 }])],
    ["amounts that aren't worth the same", false, (save) => save.reimburse(pay, [{ paymentId: bakery, amountMinor: 100, countedMinor: 1_000 }])],
    ["dollars back for a payment in euros", true, (save) => save.reimburse(pay, [{ paymentId: bakery, amountMinor: Math.round(500 * rateOf(bakery)), countedMinor: 500 }])],
    ["money out as a reimbursement", false, (save) => save.call("set_reimbursement", { p_reimbursement_id: noodles, p_links: [] })],
    ["a reimbursement that is nowhere", false, (save) => save.call("set_reimbursement", { p_reimbursement_id: NOWHERE, p_links: [] })],
    ["a payment that is nowhere", false, (save) => save.call("set_reimbursement", { p_reimbursement_id: pay, p_links: [{ payment_id: NOWHERE, amount_minor: 1, counted_minor: 1 }] })],
    ["income as the payment", false, (save) => save.call("set_reimbursement", { p_reimbursement_id: pay, p_links: [{ payment_id: income, amount_minor: 1, counted_minor: 1 }] })],
    ["more back in all than came in", false, (save) => save.call("set_reimbursement", { p_reimbursement_id: pay, p_links: rents.map((payment_id) => ({ payment_id, amount_minor: 195_000, counted_minor: 195_000 })) })],
    ["a split that is nowhere", false, (save) => save.call("set_split", { p_transaction_id: NOWHERE, p_parts: [] })],
    ["the split of a row without one", false, (save) => save.call("set_split", { p_transaction_id: market, p_parts: [] })],
    ["a split of income", false, (save) => save.call("set_split", { p_transaction_id: income, p_parts: [{ amount_minor: 1, type: "personal" }] })],
    ["a part that names half a trip", false, (save) => save.call("set_split", { p_transaction_id: market, p_parts: [{ amount_minor: -1, type: "personal", trip_id: trip }] })],
    ["parts with a trip for one of them", true, (save) => save.call("set_split", { p_transaction_id: market, p_parts: [{ amount_minor: -1_000, type: "personal", trip_id: trip, trip_category_id: tripCategory }, { amount_minor: minorOf(market) + 1_000, type: "personal", trip_id: null, trip_category_id: null }] })],
    ["new parts that leave the trip open", false, (save) => save.splitUnchecked(market, [-2_000, minorOf(market) + 2_000])],
    ["that split gone", true, (save) => save.unsplit(market)],
    ["no payment any more", true, (save) => save.reimburse(pay, [])],
    ["income again", true, (save) => save.edit(pay, { type: "income" })],
  ];

  for (const [name, saved, run] of steps) {
    const result = await run(saves(demo));
    expect(result, name).toEqual(await run(saves(real)));
    expect(result.ok, `${name}: ${JSON.stringify(result)}`).toBe(saved);
    await expectTheSame(name);
  }
});
