import type { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";
import {
  applyMigration,
  createDatabaseBefore,
  insertLinkedRows,
  insertSavingsBalance,
  insertSplitRow,
  insertTransaction,
  insertTrip,
  insertUser,
  migrationFiles,
  OWNER,
  schemaOf,
  undoLinesIn,
} from "./harness";

/**
 * The owner runs these on the hosted project together, before the app goes live
 * (step 7 of docs/deploy-steps.md). Hosted has every migration before the first.
 */
const FIRST = "20261226150000_accounts_rename_only.sql";
const LAST = "20261227130000_delete_all_data.sql";
const RUN = migrationFiles().filter((file) => file >= FIRST && file <= LAST);

/** Columns the run adds to tables that hosted has. They start out empty. */
const NEW_COLUMNS = ["trip_id", "trip_category_id", "backup_attempted_at", "backup_succeeded_at"];

/** The ones from here on can be undone, the last one first. */
const TABLES_FROM = "20261227100000_reimbursement_links.sql";

const TABLES = ["accounts", "categories", "transactions", "rules", "budget_amounts", "fx_rates", "settings"];

/** One of every kind of row hosted can hold today. All made up. */
const TODAYS_ROWS = `
  ${insertUser(OWNER)};
  ${insertTransaction(OWNER, "in-review")};
  ${insertTransaction(OWNER, "sorted", { type: "'spending'", category_id: `'${OWNER.categoryId}'`, category_source: "'manual'", note: "'Label'" })};
  ${insertTransaction(OWNER, "income", { type: "'income'", amount_minor: "500" })};
  ${insertTransaction(OWNER, "personal", { type: "'personal'" })};
  ${insertTransaction(OWNER, "saved", { type: "'saved'" })};
  ${insertTransaction(OWNER, "hidden", { hidden: "true" })};
  ${insertTransaction(OWNER, "in-euros", { currency: "'EUR'", base_rate: "'1.08'", type: "'spending'" })};
  ${insertTransaction(OWNER, "maybe-twice", { possible_duplicate: "true" })};
  ${insertTransaction(OWNER, "hidden-pair", { hidden: "true", type: "'transfer'", transfer_pair_id: "gen_random_uuid()" })};
  ${insertTransaction(OWNER, "paired", { type: "'transfer'", transfer_pair_id: "gen_random_uuid()" })};
  insert into public.rules (user_id, match_on, value, type) values ('${OWNER.id}', 'ppdId', '1', 'saved');
  insert into public.budget_amounts (user_id, month, country, category_id, amount_minor)
    values ('${OWNER.id}', '2026-10', 'US', '${OWNER.categoryId}', 50000);
  insert into public.fx_rates (user_id, rate_date, base, quote, rate)
    values ('${OWNER.id}', '2026-10-01', 'EUR', 'USD', '1.08');
  insert into public.settings (user_id) values ('${OWNER.id}')`;

async function rowsIn(db: PGlite): Promise<Record<string, unknown[]>> {
  const tables: Record<string, unknown[]> = {};
  for (const table of TABLES) {
    const { rows } = await db.query<{ row: unknown }>(
      `select to_jsonb(stored) - $1::text[] as row from public.${table} as stored order by 1`,
      [NEW_COLUMNS],
    );
    tables[table] = rows.map(({ row }) => row);
  }
  return tables;
}

describe("the run on hosted", { timeout: 60_000 }, () => {
  it("holds these migrations, in this order", () => {
    expect(RUN).toEqual([
      "20261226150000_accounts_rename_only.sql",
      "20261226150100_hidden_rows_stay_unpaired.sql",
      "20261227100000_reimbursement_links.sql",
      "20261227105000_trips.sql",
      "20261227110000_transaction_parts.sql",
      "20261227120000_savings_balances.sql",
      "20261227130000_delete_all_data.sql",
    ]);
  });

  it("changes no stored row, and ends with the schema a new project gets", async () => {
    const hosted = await createDatabaseBefore(FIRST);
    await hosted.exec(TODAYS_ROWS);
    const before = await rowsIn(hosted);
    expect(before.transactions).toHaveLength(10);

    for (const file of RUN) await applyMigration(hosted, file);

    expect(await rowsIn(hosted)).toEqual(before);
    // The files up to the last one here. Later ones aren't part of this run.
    const fresh = await createDatabaseBefore(`${LAST}~`);
    expect(await schemaOf(hosted)).toEqual(await schemaOf(fresh));
    await Promise.all([hosted.close(), fresh.close()]);
  });

  it("can be undone table by table, the last one first, with rows of every new kind stored", async () => {
    const hosted = await createDatabaseBefore(TABLES_FROM);
    const schema = await schemaOf(hosted);
    await hosted.exec(TODAYS_ROWS);
    const before = await rowsIn(hosted);
    const added = RUN.filter((file) => file >= TABLES_FROM);
    for (const file of added) await applyMigration(hosted, file);
    for (const rows of [insertLinkedRows, insertTrip, insertSplitRow, insertSavingsBalance]) {
      await hosted.exec(rows(OWNER));
    }

    for (const file of added.toReversed()) await hosted.exec(undoLinesIn(file));

    expect(await schemaOf(hosted)).toEqual(schema);
    // The new kinds of row are still there, as ordinary ones, and today's are untouched.
    const after = await rowsIn(hosted);
    expect(after.transactions).toHaveLength(10 + 5);
    expect(after.transactions).toEqual(expect.arrayContaining(before.transactions));
    expect({ ...after, transactions: [] }).toEqual({ ...before, transactions: [] });
    await hosted.close();
  });
});
