import type { SupabaseClient } from "@supabase/supabase-js";
import { addMonths, lastDayOf } from "@/features/budget/months";
import { addDays } from "@/features/fx/dates";
import { importStatements } from "@/features/import/importStatements";
import { reimbursementStore } from "@/features/reimbursements/reimbursementStore";
import { saveReimbursement } from "@/features/reimbursements/saveReimbursement";
import { rowEditStore } from "@/features/transactions/rowEditStore";
import { demoRates, ratesBetween } from "./demoRates";
import {
  ACCOUNTS,
  BERLIN_SAVINGS,
  BUDGET,
  CATEGORIES,
  monthsUpTo,
  PAID_BACK,
  RULES,
  statementsUpTo,
  TRIP,
} from "./household";
import { memoryClient } from "./memoryClient";
import { addRow, emptyTables, type MemoryTables } from "./memoryTables";
import { DAYS_TO_IMPORT } from "./settings";

export type Demo = {
  /** What the real readers, and the real import, read from and write to. */
  client: SupabaseClient;
  /** The demo's own day, as YYYY-MM-DD. */
  today: string;
};

/**
 * The last day of the month before the visitor's. The month on screen is then always over,
 * so it's never nearly empty and no row in it is still to come.
 */
export function demoDay(visitorsDay: string): string {
  return lastDayOf(addMonths(visitorsDay.slice(0, 7), -1));
}

function addBerlinBalances(tables: MemoryTables, today: string): void {
  const account = tables.rows.accounts.find(({ name }) => name === BERLIN_SAVINGS.account);
  monthsUpTo(today)
    .toReversed()
    .forEach((month, ago) =>
      addRow(tables, "savings_balances", {
        account_id: account?.id,
        balance_on: `${month}-01`,
        amount_minor: BERLIN_SAVINGS.newest - ago * BERLIN_SAVINGS.monthly,
        currency: "EUR",
      }),
    );
}

/**
 * For a year either way, so Combined can be worked out in any month a visitor pages to. The
 * app would ask for a statement there, and the demo has no other one to give.
 */
function addRates(tables: MemoryTables, today: string): void {
  for (const { date, rate } of ratesBetween(addDays(today, -730), addDays(today, 365))) {
    addRow(tables, "fx_rates", { rate_date: date, base: "EUR", quote: "USD", rate: String(rate) });
  }
}

function addChoices(tables: MemoryTables, today: string): void {
  addRow(tables, "settings", { countries: "us-and-germany" });
  for (const account of ACCOUNTS) addRow(tables, "accounts", account);
  addBerlinBalances(tables, today);
  const idOf = new Map<string, unknown>(
    CATEGORIES.map((name, position) => [name, addRow(tables, "categories", { name, position }).id]),
  );
  RULES.forEach(([value, gives], position) =>
    addRow(tables, "rules", {
      match_on: "descriptionStartsWith",
      value,
      position,
      ...(gives === "income" ? { type: gives } : { category_id: idOf.get(gives) }),
    }),
  );
  const trip = addRow(tables, "trips", { name: TRIP.name });
  TRIP.categories.forEach(([name, planned_minor], position) =>
    addRow(tables, "trip_categories", { trip_id: trip.id, name, position, planned_minor }),
  );
  for (const month of monthsUpTo(today)) {
    for (const country of ["US", "DE"] as const) {
      for (const [name, amount_minor] of Object.entries(BUDGET[country])) {
        addRow(tables, "budget_amounts", {
          month,
          country,
          category_id: idOf.get(name),
          amount_minor,
        });
      }
    }
  }
}

/**
 * Starts the demo from nothing: the household's choices, then its statements through
 * the app's own import, all but the newest days, which wait for the sample import.
 * The same day always gives the same data, and nothing leaves the browser.
 */
export async function startDemo(visitorsDay: string): Promise<Demo> {
  const today = demoDay(visitorsDay);
  return { client: memoryClient(await startTables(today)), today };
}

/** A rule can't give this type, so the household says it by hand, as the owner would on the row. */
async function sayWhatCameBack(tables: MemoryTables, client: SupabaseClient): Promise<void> {
  const report = (failure: unknown) => {
    throw failure;
  };
  const stores = { rows: rowEditStore(client, report), reimbursements: reimbursementStore(client, report) };
  for (const { id } of tables.rows.transactions.filter((row) => row.description === PAID_BACK)) {
    const saved = await saveReimbursement(stores, String(id), { links: [] });
    if (!saved.ok) throw new Error(`The demo can't start. ${saved.message}`);
  }
}

/** The tables as the demo starts with them, on the demo's own day. */
export async function startTables(today: string): Promise<MemoryTables> {
  const tables = emptyTables();
  addChoices(tables, today);
  addRates(tables, today);

  const client = memoryClient(tables);
  const result = await importStatements({
    files: statementsUpTo(addDays(today, -DAYS_TO_IMPORT), today).map(({ name, text }) => ({
      name,
      size: text.length,
      text: async () => text,
    })),
    client,
    fetch: demoRates,
    report: (failure) => {
      throw failure;
    },
    today,
    countries: "us-and-germany",
  });
  if (!result.ok) throw new Error(`The demo's statements can't be imported. ${result.message}`);
  await sayWhatCameBack(tables, client);
  return tables;
}
