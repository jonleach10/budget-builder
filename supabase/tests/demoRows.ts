import type { PGlite } from "@electric-sql/pglite";
import type { SupabaseClient } from "@supabase/supabase-js";
import { expect } from "vitest";
import { memoryClient } from "@/features/demo/memoryClient";
import { TABLE_NAMES, type MemoryTables, type Row, type TableName } from "@/features/demo/memoryTables";
import { databaseClient } from "./databaseClient";
import { createEmptyDatabase, OWNER } from "./harness";

/** Filled in this order, because a row's foreign keys have to be there first. */
export const FILL_ORDER: readonly TableName[] = [
  "settings",
  "accounts",
  "categories",
  "rules",
  "budget_amounts",
  "fx_rates",
  "savings_balances",
  "trips",
  "trip_categories",
  "transactions",
  "transaction_parts",
  "reimbursement_links",
];

/**
 * Puts the demo's rows in an empty database with the real schema, as its admin, so they
 * go in whole and every check on them runs.
 */
export async function fillFromDemo(db: PGlite, tables: MemoryTables): Promise<void> {
  await db.query("insert into auth.users (id) values ($1)", [OWNER.id]);
  for (const table of FILL_ORDER) {
    const rows = tables.rows[table];
    if (rows.length === 0) continue;
    const columns = Object.keys(rows[0]).join(", ");
    await db.query(
      `insert into public.${table} (user_id, ${columns})
       select $1, ${columns} from jsonb_populate_recordset(null::public.${table}, $2)`,
      [OWNER.id, JSON.stringify(rows)],
    );
  }
}

export type BothSides = {
  tables: MemoryTables;
  /** The demo's client, on `tables`. */
  demo: SupabaseClient;
  /** The same rows behind the real schema. */
  real: SupabaseClient;
  /** Compares every table of the two. */
  expectTheSame: (step: string) => Promise<void>;
  close: () => Promise<void>;
};

/** Columns that each side fills with a new ID of its own. */
const OWN_IDS: Readonly<Partial<Record<TableName, string>>> = { transaction_parts: "id" };

/** The demo's tables, and a copy of them in Postgres, for a test that changes both. */
export async function bothSides(
  tables: MemoryTables,
  ownIds: Readonly<Partial<Record<TableName, string>>> = OWN_IDS,
): Promise<BothSides> {
  const db = await createEmptyDatabase();
  await fillFromDemo(db, tables);
  const comparable = (table: TableName, rows: readonly Row[]) => {
    const own = ownIds[table];
    // Whether there is an ID still counts, as for a row that's in a pair.
    return rows
      .map((row) => JSON.stringify(own === undefined || row[own] === null ? row : { ...row, [own]: "its own" }))
      .sort();
  };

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

  return {
    tables,
    demo: memoryClient(tables),
    real: databaseClient(db),
    expectTheSame,
    close: () => db.close(),
  };
}
