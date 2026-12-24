import type { SupabaseClient } from "@supabase/supabase-js";
import { strToU8, zipSync } from "fflate";
import { readAllRows, ReadRowsError, type RowQuery } from "@/lib/readAllRows";
import { tableCsv } from "./backupCsv";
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
  categories: "categories",
  transactions: "transactions",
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
      if (error || typeof count !== "number") throw new ReadRowsError();
      return [name, count] as const;
    }),
  );
  return Object.fromEntries(counts) as Counts;
}

/** Every column, so a value the app doesn't know about yet is still kept. */
async function readRows(client: SupabaseClient): Promise<Rows> {
  const rows = byTable<BackupRow[]>(() => []);
  for (const { name, order } of BACKUP_TABLES) {
    rows[name] = await readAllRows(
      (options) =>
        client.from(name).select("*", options) as unknown as RowQuery<BackupRow>,
      order,
    );
  }
  return rows;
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

async function readBackup(client: SupabaseClient, madeAt: Date): Promise<BackupResult> {
  // An edit could land in one table's read and miss another's, so everything is
  // read twice. If both passes hold the same, nothing changed between the reads,
  // except an edit made and undone in between, which this can't see (ADR 0014).
  const rows = await readRows(client);
  const counts = await countRows(client);

  // A session without MFA reads and counts every table as empty. The app gives
  // every owner a settings row before it opens Settings, so none means that.
  if (counts.settings === 0) return { ok: false, message: NOTHING_READABLE };

  if (!sameRows(rows, await readRows(client))) return { ok: false, message: CHANGED };

  // The shared reader takes a short page as the last one, so an API that caps a
  // reply below a page cuts both passes short alike. Only the count shows it.
  const short = BACKUP_TABLES.find(({ name }) => rows[name].length !== counts[name]);
  if (short !== undefined) return { ok: false, message: incomplete(short.name) };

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
 * Gives a file only when every table came back whole and nothing changed meanwhile.
 */
export async function makeBackup(
  client: SupabaseClient,
  madeAt: Date,
): Promise<BackupResult> {
  try {
    return await readBackup(client, madeAt);
  } catch {
    // The error can quote what it read, so it goes no further.
    return { ok: false, message: NOT_FINISHED };
  }
}
