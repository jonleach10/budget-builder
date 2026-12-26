import type { SupabaseClient } from "@supabase/supabase-js";
import { strToU8, zipSync } from "fflate";
import type { Reporter } from "@/features/monitoring/reporter";
import { readAllRows, ReadRowsError, type RowQuery } from "@/lib/readAllRows";
import { tableCsv } from "./backupCsv";
import { BackupError, type BackupErrorCode } from "./backupError";
import {
  BACKUP_DATA_FILE,
  BACKUP_FORMAT_VERSION,
  BACKUP_TABLES,
  type BackupData,
  type BackupRow,
  type BackupTableName,
} from "./backupFormat";

export type BackupFile = { name: string; bytes: Uint8Array<ArrayBuffer> };

/** A failure's message is always one of the fixed texts here, so it never holds row data. */
export type BackupResult =
  | { ok: true; file: BackupFile }
  | { ok: false; message: string };

type Counts = Record<BackupTableName, number>;
type Rows = Record<BackupTableName, BackupRow[]>;

const TABLE_NAMES: Record<BackupTableName, string> = {
  accounts: "accounts",
  savings_balances: "savings balances",
  categories: "categories",
  trips: "trips",
  trip_categories: "trip categories",
  transactions: "transactions",
  reimbursement_links: "reimbursement links",
  transaction_parts: "split parts",
  rules: "rules",
  budget_amounts: "budget amounts",
  fx_rates: "FX rates",
  settings: "settings",
};

const NOT_FINISHED =
  "The backup didn't finish, so no file was made. Check your connection and try again.";

const CHANGED =
  "Something changed while the backup was being made, so no file was made. Try the backup again.";

const NOTHING_READABLE =
  "Your saved data can't be read, so no file was made. Log out, log in again, then try the backup.";

const OUT_OF_STEP = {
  "app-older":
    "The app is older than its database, so no file was made. Update the app, then try the backup again.",
  "app-newer":
    "The app is newer than its database, so no file was made. Run the new migrations, then try the backup again.",
} as const satisfies Partial<Record<BackupErrorCode, string>>;

function incomplete(table: BackupTableName): string {
  return `The ${TABLE_NAMES[table]} table came back incomplete, so no file was made. Try the backup again.`;
}

/** Gives every table a value, so a table can't be left out of one. */
function byTable<Value>(
  valueOf: (table: BackupTableName) => Value,
): Record<BackupTableName, Value> {
  return Object.fromEntries(
    BACKUP_TABLES.map(({ name }) => [name, valueOf(name)]),
  ) as Record<BackupTableName, Value>;
}

/** How many rows the database holds, counted apart from reading them. */
async function countRows(client: SupabaseClient): Promise<Counts> {
  const counts = await Promise.all(
    BACKUP_TABLES.map(async ({ name }) => {
      const { count, error } = await client
        .from(name)
        .select("*", { count: "exact", head: true });
      // A failed count can come back with no error and no count.
      if (error || typeof count !== "number") throw new ReadRowsError("count-backup-rows");
      return [name, count] as const;
    }),
  );
  return Object.fromEntries(counts) as Counts;
}

/** Every column, so one the format doesn't have shows up, and stops the backup. */
async function readRows(client: SupabaseClient): Promise<Rows> {
  const rows = byTable<BackupRow[]>(() => []);
  for (const { name, order } of BACKUP_TABLES) {
    rows[name] = await readAllRows(
      (options) =>
        client.from(name).select("*", options) as unknown as RowQuery<BackupRow>,
      order,
      // It doesn't name the table: the message on screen does.
      { operation: "read-backup" },
    );
  }
  return rows;
}

/**
 * Which one is behind when the tables' columns aren't the format's, or null when
 * they are. A restore takes only its format's own columns, so a file with others
 * could never be used. Every row in a reply has the same columns, so one row
 * shows them. A table with no rows shows none, and has no value to leave out.
 */
function outOfStep(rows: Rows): keyof typeof OUT_OF_STEP | null {
  for (const { name, columns } of BACKUP_TABLES) {
    const [row] = rows[name];
    if (row === undefined) continue;
    const known: readonly string[] = columns;
    if (Object.keys(row).some((column) => !known.includes(column))) return "app-older";
    if (known.some((column) => !Object.hasOwn(row, column))) return "app-newer";
  }
  return null;
}

/** Whether both passes hold the same rows in the same order, with every value the same. */
function sameRows(first: Rows, second: Rows): boolean {
  return BACKUP_TABLES.every(
    ({ name }) => JSON.stringify(first[name]) === JSON.stringify(second[name]),
  );
}

/** Such as "budget-builder-backup-2026-12-24-0815-utc.zip". */
function fileName(madeAt: string): string {
  const [date, time] = madeAt.split("T");
  return `budget-builder-backup-${date}-${time.slice(0, 5).replace(":", "")}-utc.zip`;
}

function zipOf(data: BackupData, madeAt: Date): BackupFile {
  const files = Object.fromEntries(
    BACKUP_TABLES.map(({ name }) => [
      `${name}.csv`,
      strToU8(tableCsv(name, data.rows[name])),
    ]),
  );
  files[BACKUP_DATA_FILE] = strToU8(JSON.stringify(data));
  return { name: fileName(data.madeAt), bytes: zipSync(files, { mtime: madeAt }) };
}

async function readBackup(
  client: SupabaseClient,
  madeAt: Date,
  report: Reporter,
): Promise<BackupResult> {
  /** The report gets the code alone, never the message, which can name a table. */
  function stopped(code: BackupErrorCode, message: string): BackupResult {
    report(new BackupError(code));
    return { ok: false, message };
  }

  // An edit could land in one table's read and miss another's, so everything is
  // read twice. If both passes hold the same, nothing changed between the reads,
  // except an edit made and undone in between, which this can't see (ADR 0014).
  const rows = await readRows(client);
  const counts = await countRows(client);

  // A session without MFA reads and counts every table as empty. The app gives
  // every owner a settings row before it opens Settings, so none means that.
  if (counts.settings === 0) return stopped("nothing-readable", NOTHING_READABLE);

  const step = outOfStep(rows);
  if (step !== null) return stopped(step, OUT_OF_STEP[step]);

  if (!sameRows(rows, await readRows(client))) return stopped("changed-meanwhile", CHANGED);

  // The shared reader takes a short page as the last one, so an API that caps a
  // reply below a page cuts both passes short alike. Only the count shows it.
  const short = BACKUP_TABLES.find(({ name }) => rows[name].length !== counts[name]);
  if (short !== undefined) return stopped("table-incomplete", incomplete(short.name));

  const data: BackupData = {
    formatVersion: BACKUP_FORMAT_VERSION,
    madeAt: madeAt.toISOString(),
    counts,
    rows,
  };
  return { ok: true, file: zipOf(data, madeAt) };
}

/**
 * Reads every table as this session, so row-level security stays in force, and
 * builds the zip: one CSV per table to read, and `data.json` to restore from.
 * Gives a file only when every table came back whole, with the format's own
 * columns, and nothing changed meanwhile. `report` hears why there's none.
 */
export async function makeBackup(
  client: SupabaseClient,
  madeAt: Date,
  report: Reporter,
): Promise<BackupResult> {
  try {
    return await readBackup(client, madeAt, report);
  } catch (error) {
    // The error can quote what it read, so only its report, which is scrubbed, goes further.
    report(error);
    return { ok: false, message: NOT_FINISHED };
  }
}
