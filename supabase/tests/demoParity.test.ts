import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readBudgetViews, readOverviewViews } from "@/features/budget/readScreens";
import { demoRates } from "@/features/demo/demoRates";
import { statementsUpTo } from "@/features/demo/household";
import { memoryClient } from "@/features/demo/memoryClient";
import {
  addRow,
  emptyTables,
  JOINS,
  TABLE_NAMES,
  type MemoryTables,
  type Row,
  type TableName,
} from "@/features/demo/memoryTables";
import { startTables } from "@/features/demo/startDemo";
import { importStatements } from "@/features/import/importStatements";
import { readReviewInbox } from "@/features/review/readInbox";
import { readTransactionsScreen } from "@/features/transactions/readTransactions";
import type { DataSource } from "@/lib/dataSource";
import { databaseClient } from "./databaseClient";
import { createEmptyDatabase, OWNER } from "./harness";

/**
 * The demo answers the app's reads, and its import, from arrays. These tests give the same
 * rows and the same files to the real schema on Postgres, and compare what comes back.
 */

const TODAY = "2027-01-20";
const MONTH = "2027-01";

/** Filled in this order, because a row's foreign keys have to be there first. */
const FILL_ORDER: readonly TableName[] = [
  "settings",
  "accounts",
  "categories",
  "rules",
  "budget_amounts",
  "fx_rates",
  "savings_balances",
  "transactions",
  "transaction_parts",
  "reimbursement_links",
];

/** As the database's admin, so the rows go in whole, with every check on them. */
async function fill(db: PGlite, tables: MemoryTables): Promise<void> {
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

const sourceOf = (client: Awaited<ReturnType<DataSource["connect"]>>): DataSource => ({
  connect: async () => client,
  report: (failure) => {
    throw failure;
  },
});

describe("the demo's tables", () => {
  let db: PGlite;
  beforeAll(async () => {
    db = await createEmptyDatabase();
  }, 60_000);
  afterAll(() => db.close());

  it("hold columns the real ones have, and leave out only what no screen of the demo reads", async () => {
    const { rows } = await db.query<{ name: string }>(
      `select table_name || '.' || column_name as name from information_schema.columns
       where table_schema = 'public' and table_name = any($1)`,
      [TABLE_NAMES],
    );
    const real = new Set(rows.map(({ name }) => name));
    const held = TABLE_NAMES.flatMap((table) =>
      Object.keys(addRow(emptyTables(), table, {})).map((column) => `${table}.${column}`),
    );
    expect(held.filter((name) => !real.has(name))).toEqual([]);
    expect([...FILL_ORDER].sort()).toEqual([...TABLE_NAMES].sort());

    // Every table names its owner, and the demo has only one.
    const leftOut = [...real].filter((name) => !held.includes(name) && !name.endsWith(".user_id"));
    expect(leftOut.sort()).toEqual([
      "accounts.created_at",
      "budget_amounts.currency",
      "settings.backup_attempted_at",
      "settings.backup_succeeded_at",
      "settings.base_currency",
      "transactions.created_at",
    ]);
  });

  it("give a new row what the real ones give it", async () => {
    const { rows } = await db.query<{ name: string; value: string | null }>(
      `select table_name || '.' || column_name as name, column_default as value
       from information_schema.columns where table_schema = 'public' and table_name = any($1)`,
      [TABLE_NAMES],
    );
    // Such as 0, false or 'USD'::text. An ID is made in each its own way.
    const plain = (value: string | null) => value?.replace(/::.*$/, "").replaceAll("'", "") ?? null;
    const real = new Map(rows.map(({ name, value }) => [name, plain(value)]));
    for (const table of TABLE_NAMES) {
      const given = addRow(emptyTables(), table, {});
      for (const [column, value] of Object.entries(given)) {
        if (column === "id") continue;
        expect(value === null ? null : String(value), `${table}.${column}`).toBe(real.get(`${table}.${column}`));
      }
    }
  });

  it("join by keys the schema has", async () => {
    const { rows } = await db.query<{ key: string; holder: string; target: string }>(
      `select conname as key, conrelid::regclass::text as holder, confrelid::regclass::text as target
       from pg_constraint where contype = 'f' and conname = any($1)`,
      [Object.keys(JOINS)],
    );
    expect(rows.map(({ key, holder, target }) => [key, holder, target]).sort()).toEqual(
      Object.entries(JOINS)
        .map(([key, { from, to, many }]) => (many ? [key, to, from] : [key, from, to]))
        .sort(),
    );
  });
});

describe("the demo's readers", { timeout: 60_000 }, () => {
  let db: PGlite;
  let demo: DataSource;
  let real: DataSource;
  beforeAll(async () => {
    const tables = await startTables(TODAY);
    db = await createEmptyDatabase();
    await fill(db, tables);
    // Backwards, so a read that should sort and does not is found out.
    for (const table of TABLE_NAMES) tables.rows[table].reverse();
    demo = sourceOf(memoryClient(tables));
    real = sourceOf(databaseClient(db));
  }, 60_000);
  afterAll(() => db.close());

  it.each(["us-and-germany", "us-only"] as const)("give what Postgres gives, %s", async (countries) => {
    for (const month of [MONTH, "2026-12", "2026-03"]) {
      const screens = (source: DataSource) =>
        Promise.all([
          readOverviewViews(source, month, MONTH, countries),
          readBudgetViews(source, month, countries),
          readTransactionsScreen(source, month, countries),
        ]);
      const [overview, budget, transactions] = await screens(demo);
      expect(overview.screens.us).toMatchObject({ status: "ready" });
      expect(budget.screens.us).toMatchObject({ status: "ready" });
      expect(transactions?.lines.length).toBeGreaterThan(20);
      expect([overview, budget, transactions]).toEqual(await screens(real));
    }
    const inbox = await readReviewInbox(demo, MONTH, countries);
    expect(inbox?.groups.length).toBeGreaterThan(0);
    expect(inbox).toEqual(await readReviewInbox(real, MONTH, countries));
  });

  it("sort, limit and page as Postgres does", async () => {
    const asked = async (source: DataSource) => {
      const client = await source.connect();
      const rows = () => client.from("transactions").select("id, posted_on");
      const answers = [
        await rows().order("posted_on", { ascending: false }).order("id").limit(5),
        await rows().order("posted_on").order("id").range(100, 139),
        await client.from("fx_rates").select("rate_date").order("rate_date", { ascending: false }).limit(1),
      ];
      return answers.map(({ data }) => data);
    };
    const answers = await asked(demo);
    expect(answers.map((rows) => rows?.length)).toEqual([5, 40, 1]);
    expect(answers).toEqual(await asked(real));
  });
});

describe("the demo's import", { timeout: 60_000 }, () => {
  /** Rows with no ID of their own making, so two stores can be compared. */
  function comparable(transactions: readonly Row[]): Row[] {
    const keyOf = (row: Row) => `${row.account_id} ${row.fingerprint}`;
    const partners = Map.groupBy(
      transactions.filter((row) => row.transfer_pair_id !== null),
      (row) => row.transfer_pair_id,
    );
    return transactions
      .map(({ transfer_pair_id: pair, ...row }) => ({
        ...row,
        id: null,
        pair: pair === null ? null : (partners.get(pair) ?? []).map(keyOf).sort(),
      }))
      .sort((a, b) => (keyOf(a) < keyOf(b) ? -1 : 1));
  }

  it("stores what the database's own function stores: at first, with newer days, and twice over", async () => {
    const started = await startTables(TODAY);
    const choices: MemoryTables = { ...emptyTables(), rows: { ...started.rows, transactions: [], fx_rates: [] } };
    const db = await createEmptyDatabase();
    await fill(db, choices);
    const run = (client: ReturnType<typeof memoryClient>, lastDay: string) =>
      importStatements({
        files: statementsUpTo(lastDay, TODAY).map(({ name, text }) => ({
          name,
          size: text.length,
          text: async () => text,
        })),
        client,
        fetch: demoRates,
        report: (failure) => {
          throw failure;
        },
        today: TODAY,
        countries: "us-and-germany",
      });

    // The sample import brings the newest days later, and pairs them with rows already stored.
    const imports = [
      { lastDay: "2027-01-07", areNew: (rows: number) => rows > 300 },
      { lastDay: TODAY, areNew: (rows: number) => rows > 10 && rows < 60 },
      { lastDay: TODAY, areNew: (rows: number) => rows === 0 },
    ];
    for (const { lastDay, areNew } of imports) {
      const result = await run(memoryClient(choices), lastDay);
      expect(result).toEqual(await run(databaseClient(db), lastDay));
      if (!result.ok) throw new Error(result.message);
      expect(areNew(result.summary.newRows), `${result.summary.newRows} new`).toBe(true);
    }

    const columns = Object.keys(choices.rows.transactions[0]);
    const { rows } = await db.query<{ row: Row }>("select to_jsonb(stored) as row from public.transactions as stored");
    const real = rows.map(({ row }) => Object.fromEntries(columns.map((column) => [column, row[column]])));
    expect(comparable(choices.rows.transactions)).toEqual(comparable(real));
    expect(choices.rows.transactions.filter(({ transfer_pair_id }) => transfer_pair_id !== null).length).toBeGreaterThan(40);

    const rates = await db.query("select rate_date::text, base, quote, rate from public.fx_rates order by 1");
    expect([...choices.rows.fx_rates].sort((a, b) => (String(a.rate_date) < String(b.rate_date) ? -1 : 1))).toEqual(rates.rows);
    await db.close();
  });
});
