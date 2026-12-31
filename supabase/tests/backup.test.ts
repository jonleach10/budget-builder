import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import Papa from "papaparse";
import { MONEY_COLUMNS } from "@/features/data/backupCsv";
import {
  BACKUP_DATA_FILE,
  BACKUP_TABLES,
  type BackupData,
  type BackupTableName,
} from "@/features/data/backupFormat";
import { makeBackup, type BackupResult } from "@/features/data/makeBackup";
import { readBackup } from "@/features/data/readBackup";
import { ignoreReports } from "@/features/monitoring/__fixtures__/fakeReporter";
import { apiReads, type ApiReadOptions } from "./apiReads";
import {
  createTestDatabase,
  insertLinkedRows,
  insertSavingsBalance,
  insertSplitRow,
  insertTransaction,
  insertTrip,
  LOGGED_OUT,
  OTHER,
  OWNER,
  passwordOnly,
  withMfa,
  type Session,
} from "./harness";

const MADE_AT = new Date("2026-12-24T08:15:30.000Z");

/** Bank text, a label and a hidden row a backup has to keep. All synthetic. */
const BANK_TEXT = "SYNTHETIC GIFT SHOP";
const FORMULA_LABEL = "=HYPERLINK(\"https://example.invalid\")";
const EXTRA_ROWS = 24;

let db: PGlite;

/** Its own database, for a test that changes rows. */
async function seededDatabase(): Promise<PGlite> {
  const seeded = await createTestDatabase();
  await seeded.exec(`
    ${insertTransaction(OWNER, "every-field", {
      purchased_on: "'2026-09-29'",
      amount_minor: "-9007199254740991",
      description: `'${BANK_TEXT}'`,
      purpose: "'SYNTHETIC PURPOSE'",
      original_amount_minor: "-1100",
      original_currency: "'EUR'",
      original_rate: "'1.1364'",
      bank_type: "'DEBIT_CARD'",
      bank_category: "'Shopping'",
      ppd_id: "'PPD0001'",
      ordering_party_id: "'ORDER0001'",
      transfer_number: "'T0001'",
      balance_minor: "120005",
      type: "'spending'",
      category_id: `'${OWNER.categoryId}'`,
      category_source: "'manual'",
      note: `'${FORMULA_LABEL}'`,
      created_at: "'2026-10-02T03:04:05.123456Z'",
    })};
    ${insertTransaction(OWNER, "hidden-row", { hidden: "true", note: "'Not ours'" })};
    ${insertLinkedRows(OWNER)};
    ${insertSavingsBalance(OWNER)};
    ${insertSplitRow(OWNER)};
    ${insertTrip(OWNER)};
    ${Array.from({ length: EXTRA_ROWS }, (_, index) =>
      insertTransaction(OWNER, `extra-${index}`),
    ).join(";\n")};
  `);
  return seeded;
}

beforeAll(async () => {
  db = await seededDatabase();
}, 60_000);

function backUp(
  from: PGlite = db,
  session: Session = withMfa(OWNER),
  options: ApiReadOptions = {},
): Promise<BackupResult> {
  return makeBackup(apiReads(from, session, options), MADE_AT, ignoreReports);
}

/** The files in the zip, by name. */
function filesIn(result: BackupResult): Record<string, string> {
  if (!result.ok) throw new Error(result.message);
  return Object.fromEntries(
    Object.entries(unzipSync(result.file.bytes)).map(([name, bytes]) => [
      name,
      strFromU8(bytes),
    ]),
  );
}

function dataIn(result: BackupResult): BackupData {
  return JSON.parse(filesIn(result)[BACKUP_DATA_FILE]) as BackupData;
}

/** What's stored, read past row-level security, so it can't share the backup's blind spots. */
async function storedRows(from: PGlite, table: BackupTableName, userId: string) {
  const { rows } = await from.query<{ row: Record<string, unknown> }>(
    `select to_jsonb(stored) as row from public.${table} as stored
     where user_id = $1`,
    [userId],
  );
  return rows.map(({ row }) => row);
}

function sorted(rows: readonly unknown[]): string[] {
  return rows.map((row) => JSON.stringify(row)).sort();
}

describe("a backup", () => {
  it("holds a CSV for every table and the exact copy, in one zip named by its time", async () => {
    const result = await backUp();

    expect(result).toMatchObject({
      ok: true,
      file: { name: "budget-builder-backup-2026-12-24-0815-utc.zip" },
    });
    expect(Object.keys(filesIn(result)).sort()).toEqual([
      "accounts.csv",
      "budget_amounts.csv",
      "categories.csv",
      "data.json",
      "fx_rates.csv",
      "reimbursement_links.csv",
      "rules.csv",
      "savings_balances.csv",
      "settings.csv",
      "transaction_parts.csv",
      "transactions.csv",
      "trip_categories.csv",
      "trips.csv",
    ]);
  });

  it("keeps every stored value of every row in data.json, hidden rows and labels included", async () => {
    const data = dataIn(await backUp());

    expect(data.formatVersion).toBe(5);
    expect(data.madeAt).toBe("2026-12-24T08:15:30.000Z");
    for (const { name } of BACKUP_TABLES) {
      const stored = await storedRows(db, name, OWNER.id);
      expect(stored.length, name).toBeGreaterThan(0);
      expect(sorted(data.rows[name]), name).toEqual(sorted(stored));
      expect(data.counts[name], name).toBe(stored.length);
    }
    expect(data.rows.transactions).toContainEqual(
      expect.objectContaining({
        fingerprint: "every-field",
        amount_minor: -9007199254740991,
        note: FORMULA_LABEL,
        created_at: "2026-10-02T03:04:05.123456+00:00",
      }),
    );
    expect(data.rows.transactions).toContainEqual(
      expect.objectContaining({ fingerprint: "hidden-row", hidden: true, note: "Not ours" }),
    );
  });

  it("holds nothing but the format's own parts and tables, so nothing from auth", async () => {
    const data = dataIn(await backUp());
    const names = BACKUP_TABLES.map(({ name }) => name);

    expect(Object.keys(data)).toEqual(["formatVersion", "madeAt", "counts", "rows"]);
    expect(Object.keys(data.rows)).toEqual(names);
    expect(Object.keys(data.counts)).toEqual(names);
  });

  it("holds none of another owner's rows, because row-level security stays in force", async () => {
    const files = filesIn(await backUp());

    for (const [name, content] of Object.entries(files)) {
      expect(content, name).not.toContain(OTHER.id);
      expect(content, name).not.toContain(OTHER.accountId);
    }
  });

  it("gives each CSV every row, with exact decimals and formulas made safe", async () => {
    const files = filesIn(await backUp());

    for (const { name } of BACKUP_TABLES) {
      const { data: rows } = Papa.parse<Record<string, string>>(files[`${name}.csv`], {
        header: true,
      });
      expect(rows.length, name).toBe((await storedRows(db, name, OWNER.id)).length);
    }
    const { data: transactions } = Papa.parse<Record<string, string>>(
      files["transactions.csv"],
      { header: true },
    );
    expect(transactions).toContainEqual(
      expect.objectContaining({
        fingerprint: "every-field",
        amount: "-90071992547409.91",
        currency: "USD",
        original_amount: "-11.00",
        balance: "1200.05",
        balance_currency: "USD",
        note: `'${FORMULA_LABEL}`,
      }),
    );
    const { data: budgets } = Papa.parse<Record<string, string>>(
      files["budget_amounts.csv"],
      { header: true },
    );
    expect(budgets).toEqual([
      expect.objectContaining({ month: "2026-10", amount: "500.00", currency: "USD" }),
    ]);
  });

  it("reads every page when a table is longer than one", async () => {
    const long = await createTestDatabase();
    await long.exec(`
      insert into public.fx_rates (user_id, rate_date, base, quote, rate)
      select '${OWNER.id}', date '2000-01-01' + day, 'EUR', 'USD', '1.1'
      from generate_series(1, 2300) as day
    `);

    const data = dataIn(await backUp(long));

    expect(data.counts.fx_rates).toBe(2301);
    expect(sorted(data.rows.fx_rates)).toEqual(
      sorted(await storedRows(long, "fx_rates", OWNER.id)),
    );
  }, 30_000);
});

describe("a backup that can't be whole", () => {
  it("fails, naming the table, when the API gives fewer rows than are stored", async () => {
    // A cap under the shared reader's page size, which it takes as the last page.
    const result = await backUp(db, withMfa(OWNER), { maxRows: 10 });

    expect(result).toEqual({
      ok: false,
      message:
        "The transactions table came back incomplete, so no file was made. Try the backup again.",
    });
  });

  it("fails without MFA, where every table reads and counts as empty", async () => {
    await expect(backUp(db, passwordOnly(OWNER))).resolves.toEqual({
      ok: false,
      message:
        "Your saved data can't be read, so no file was made. Log out, log in again, then try the backup.",
    });
  });

  it("fails logged out, with a message that holds nothing the database said", async () => {
    await expect(backUp(db, LOGGED_OUT)).resolves.toEqual({
      ok: false,
      message:
        "The backup didn't finish, so no file was made. Check your connection and try again.",
    });
  });
});

/**
 * A migration runs on hosted before its code ships, and an older app works with
 * the newer tables. A file made then would hold a column its format doesn't
 * have, and no restore would take it.
 */
describe("a backup when the app and its database are out of step", () => {
  /** What the backup says, or that a restore takes its file. Never prints a zip. */
  async function saidAfter(sql: string): Promise<string> {
    const changed = await createTestDatabase();
    await changed.exec(sql);
    const result = await backUp(changed);
    // Left open, it holds about 200 MB for as long as the worker runs.
    await changed.close();
    if (!result.ok) return result.message;
    return readBackup(result.file.bytes).ok ? "a file a restore takes" : "a file a restore refuses";
  }

  it.each([
    ["settings", "alter table public.settings add column extra timestamptz"],
    [
      "transactions, holding text",
      "alter table public.transactions add column extra text default 'SYNTHETIC SHOP'",
    ],
  ])("gives no file when the database has a new column in %s", async (_table, sql) => {
    await expect(saidAfter(sql)).resolves.toBe(
      "The app is older than its database, so no file was made. Update the app, then try the backup again.",
    );
  }, 30_000);

  it("gives no file when the database is missing a column the app knows", async () => {
    await expect(
      saidAfter("alter table public.settings drop column countries"),
    ).resolves.toBe(
      "The app is newer than its database, so no file was made. Run the new migrations, then try the backup again.",
    );
  }, 30_000);

  it("can't see a new column in a table with no rows, and gives a file that still restores", async () => {
    // The API sends columns only with rows. Nothing is left out, because there's no row to hold a value.
    await expect(
      saidAfter("delete from public.rules; alter table public.rules add column extra text"),
    ).resolves.toBe("a file a restore takes");
  }, 30_000);

  it("gives a file a restore takes when the two are in step", async () => {
    await expect(saidAfter("select 1")).resolves.toBe("a file a restore takes");
  }, 30_000);
});

describe("the backup format, against the real schema", () => {
  it("sorts every table by its key, and by nothing the owner can change, so no row moves between pages", async () => {
    const { rows } = await db.query<{ name: string; key: string[]; editable: string[] }>(
      `select c.relname as name,
         (select array_agg(a.attname::text) from pg_attribute a
          where a.attrelid = c.oid and a.attnum = any(k.conkey)) as key,
         (select coalesce(array_agg(a.attname::text), '{}') from pg_attribute a
          where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
            and has_column_privilege('authenticated', c.oid, a.attnum, 'UPDATE')) as editable
       from pg_class c
       join pg_constraint k on k.conrelid = c.oid and k.contype = 'p'
       where c.relnamespace = 'public'::regnamespace`,
    );
    expect(rows).toHaveLength(BACKUP_TABLES.length);

    for (const { name, order } of BACKUP_TABLES) {
      const table = rows.find((row) => row.name === name);
      const sortedBy: readonly string[] = order;
      // Every row belongs to the one owner, so user_id tells none of them apart.
      const missing = table?.key.filter(
        (column) => column !== "user_id" && !sortedBy.includes(column),
      );
      const changeable = sortedBy.filter(
        (column) => !table?.key.includes(column) && table?.editable.includes(column),
      );
      expect({ name, missing, changeable }).toEqual({ name, missing: [], changeable: [] });
    }
  });

  it("covers every table and column, so a new one fails here until the backup holds it", async () => {
    const { rows } = await db.query<{ name: string; columns: string[] }>(
      `select c.relname as name, array_agg(a.attname::text order by a.attnum) as columns
       from pg_class c
       join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
       where c.relkind in ('r', 'p') and c.relnamespace = 'public'::regnamespace
       group by c.relname
       order by c.relname`,
    );
    const covered = BACKUP_TABLES.map(({ name, columns }) => ({
      name,
      columns: [...columns],
    })).sort((a, b) => (a.name < b.name ? -1 : 1));

    expect(covered).toEqual(rows);
  });

  it("knows every column of minor units, so a CSV never shows one as a whole number", async () => {
    const { rows } = await db.query<{ name: string }>(
      `select c.relname || '.' || a.attname as name
       from pg_class c
       join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
       where c.relkind in ('r', 'p') and c.relnamespace = 'public'::regnamespace
         and (a.atttypid = 'public.minor_units'::regtype or a.attname like '%minor%')`,
    );
    const known = Object.entries(MONEY_COLUMNS).flatMap(([table, columns]) =>
      Object.keys(columns).map((column) => `${table}.${column}`),
    );

    expect(known.sort()).toEqual(rows.map((row) => row.name).sort());
  });

  it("names every generated column, which a restore leaves out", async () => {
    const { rows } = await db.query<{ name: string }>(
      `select c.relname || '.' || a.attname as name
       from pg_class c
       join pg_attribute a on a.attrelid = c.oid and a.attgenerated <> ''
       where c.relnamespace = 'public'::regnamespace`,
    );
    const named = BACKUP_TABLES.flatMap(({ name, generated }) =>
      generated.map((column) => `${name}.${column}`),
    );

    expect(named).toEqual(rows.map((row) => row.name));
  });

  it("lists a table after every table its rows point to, so a restore can load them in order", async () => {
    const { rows } = await db.query<{ child: string; parent: string }>(
      `select child.relname as child, parent.relname as parent
       from pg_constraint f
       join pg_class child on child.oid = f.conrelid
       join pg_class parent on parent.oid = f.confrelid
       where f.contype = 'f' and parent.relnamespace = 'public'::regnamespace`,
    );
    const order: string[] = BACKUP_TABLES.map(({ name }) => name);

    expect(rows.length).toBeGreaterThan(0);
    for (const { child, parent } of rows) {
      expect(order.indexOf(parent), `${parent} before ${child}`).toBeLessThan(
        order.indexOf(child),
      );
    }
  });
});
