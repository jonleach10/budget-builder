import type { PGlite } from "@electric-sql/pglite";
import type { MemoryTables, TableName } from "@/features/demo/memoryTables";
import { OWNER } from "./harness";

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
