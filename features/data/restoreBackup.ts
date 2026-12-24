import type { SupabaseClient } from "@supabase/supabase-js";
import {
  BACKUP_TABLES,
  type BackupData,
  type BackupRow,
  type BackupTableName,
} from "./backupFormat.ts";

type Counts = Readonly<Record<BackupTableName, number>>;

/** A failure's message holds fixed text, table names, counts and an error's code, never its words. */
export type RestoreResult =
  | { ok: true; counts: Counts }
  | { ok: false; message: string };

type Refusal = { ok: false; message: string };

/** Rows sent in one request, which Postgres stores all of or none of. */
const ROWS_PER_WRITE = 500;

const NOT_REACHED =
  "The project didn't answer this URL and secret key, so nothing was restored. Check both, and your connection.";

const NO_LOGIN =
  "This project has no login yet, so nothing was restored. Add yours in the Supabase dashboard, then run the restore again.";

const MANY_LOGINS =
  "This project has more than one login, so nothing was restored. A new project has only yours.";

const NO_TABLES =
  "This project doesn't have all the app's tables yet, so nothing was restored. Apply the migrations, then run the restore again.";

const NO_GRANT =
  "The secret key can't use this project's tables yet, so nothing was restored. Run the grant from the restore steps, then run the restore again.";

const HOLDS_ROWS =
  "This project already holds rows, so nothing was restored. A restore only goes into a new, empty project. Check that the URL and secret key are the new project's.";

const NOT_CONFIRMED = "Nothing was restored, because you didn't confirm.";

const START_AGAIN =
  "Don't use it. The backup file is unchanged. Delete this project in the Supabase dashboard, then start again from step 1 with a new one.";

const NOT_COUNTED = `The rows were sent but can't be counted, so this project may hold only part of the backup. ${START_AGAIN}`;

/** With a code, the database answered, so the connection isn't the cause. */
function firstWriteFailed(where: string, hasCode: boolean): string {
  const next = hasCode
    ? "Run the restore again. If it stops here twice, ask for help with the table and the code."
    : "Check your connection, then run the restore again.";
  return `The first write failed at ${where}, so nothing was restored and the project is still empty. ${next}`;
}

function stoppedPartway(where: string): string {
  return `The restore stopped at ${where}, so this project may hold only part of the backup. ${START_AGAIN}`;
}

/** What Supabase's API and Postgres answer for a table or a column that isn't there. */
const MISSING = new Set(["PGRST205", "42P01", "42703"]);

/** What Postgres answers when a role has no rights to a table. */
const NO_RIGHTS = "42501";

/** How Postgres and Supabase's API write a code, such as "23514" or "PGRST204". */
const CODE = /^[A-Z0-9]{5,8}$/;

/**
 * The error's code, or null if it has none that looks like one. It says what
 * kind of fault it was. The error's other fields can quote a row, so nothing
 * else is ever taken from it.
 */
function codeOf(error: unknown): string | null {
  const code = (error as { code?: unknown } | null | undefined)?.code;
  return typeof code === "string" && CODE.test(code) ? code : null;
}

function refused(message: string): Refusal {
  return { ok: false, message };
}

function isRefusal(value: object): value is Refusal {
  return "ok" in value && value.ok === false;
}

function refusalFor(error: unknown): Refusal {
  const code = codeOf(error);
  if (code !== null && MISSING.has(code)) return refused(NO_TABLES);
  return refused(code === NO_RIGHTS ? NO_GRANT : NOT_REACHED);
}

/**
 * Every row in every table, whoever owns it: a secret key reads past row-level
 * security. Naming the columns finds a project whose migrations are behind,
 * which otherwise wouldn't show until a write failed partway.
 */
async function countRows(client: SupabaseClient): Promise<Counts | Refusal> {
  const counts: Partial<Record<BackupTableName, number>> = {};
  for (const { name, columns } of BACKUP_TABLES) {
    const { count, error } = await client
      .from(name)
      .select(columns.join(","), { count: "exact" })
      .limit(0);
    if (error || typeof count !== "number") return refusalFor(error);
    counts[name] = count;
  }
  return counts as Counts;
}

/** The new project's one login, once it's sure the project is ready and empty. */
async function emptyProjectsLogin(client: SupabaseClient): Promise<{ userId: string } | Refusal> {
  // Only a secret key may list logins, so a key that would count every table
  // as empty, because row-level security hides the rows, stops here.
  const { data, error } = await client.auth.admin.listUsers({ page: 1, perPage: 2 });
  if (error) return refused(NOT_REACHED);

  const counts = await countRows(client);
  if (isRefusal(counts)) return counts;
  // Before the logins, because it's the refusal that matters most.
  if (Object.values(counts).some((count) => count > 0)) return refused(HOLDS_ROWS);

  const [login, another] = data.users;
  if (login === undefined) return refused(NO_LOGIN);
  if (another !== undefined) return refused(MANY_LOGINS);
  return { userId: login.id };
}

/** The row as it was, under the new login, without the columns Postgres works out. */
function rowFor(userId: string, row: BackupRow, generated: readonly string[]): BackupRow {
  const kept = Object.entries(row).filter(([column]) => !generated.includes(column));
  return { ...Object.fromEntries(kept), user_id: userId };
}

type FailedWrite = { table: BackupTableName; code: string | null };

/** Sends one table's rows. Gives the failure as soon as one request fails, or null. */
async function writeTable(
  client: SupabaseClient,
  table: BackupTableName,
  rows: readonly BackupRow[],
): Promise<FailedWrite | null> {
  try {
    for (let start = 0; start < rows.length; start += ROWS_PER_WRITE) {
      // Only ever an insert. A row that's already there makes it fail, and stays as it is.
      const { error } = await client.from(table).insert(rows.slice(start, start + ROWS_PER_WRITE));
      if (error) return { table, code: codeOf(error) };
    }
    return null;
  } catch (error) {
    return { table, code: codeOf(error) };
  }
}

/** Writes every table in the format's order, and stops at the first failure. */
async function writeRows(
  client: SupabaseClient,
  data: BackupData,
  userId: string,
): Promise<FailedWrite | null> {
  for (const { name, generated } of BACKUP_TABLES) {
    const rows = data.rows[name].map((row) => rowFor(userId, row, generated));
    const failure = await writeTable(client, name, rows);
    if (failure !== null) return failure;
  }
  return null;
}

/** Says where it stopped and the kind of fault, so one that would come back every time can be told apart. */
async function failedWrite(
  client: SupabaseClient,
  { table, code }: FailedWrite,
): Promise<Refusal> {
  const where = code === null ? table : `${table} (code ${code})`;
  const counts = await countRows(client).catch(() => null);
  const stillEmpty =
    counts !== null &&
    !isRefusal(counts) &&
    Object.values(counts).every((count) => count === 0);
  if (!stillEmpty) return refused(stoppedPartway(where));
  return refused(code === NO_RIGHTS ? NO_GRANT : firstWriteFailed(where, code !== null));
}

/** Such as "transactions 1204 of 1205", for each table that differs. */
function differences(counts: Counts, expected: Counts): string[] {
  return BACKUP_TABLES.filter(({ name }) => counts[name] !== expected[name]).map(
    ({ name }) => `${name} ${counts[name]} of ${expected[name]}`,
  );
}

/** Writes everything, then checks each table holds as many rows as the file says. */
async function writeAndCount(
  client: SupabaseClient,
  data: BackupData,
  userId: string,
): Promise<RestoreResult> {
  const failure = await writeRows(client, data, userId);
  if (failure !== null) return failedWrite(client, failure);

  // A throw here is a lost connection, and the error can quote a row, so it goes no further.
  const counts = await countRows(client).catch(() => null);
  if (counts === null || isRefusal(counts)) return refused(NOT_COUNTED);
  const different = differences(counts, data.counts);
  if (different.length === 0) return { ok: true, counts };
  return refused(
    `The project's rows don't match the backup: ${different.join(", ")}. ${START_AGAIN}`,
  );
}

/**
 * Loads a backup into a new, empty project, under its one login. `client` holds
 * the project's secret key. Nothing is written until the project has been found
 * empty, `confirm` has said yes, and it has been found empty again.
 *
 * Each request is its own transaction, so a failure can leave part of the
 * backup behind. Nothing here deletes it, on purpose (see docs/adr/0017): the
 * owner deletes the new project instead. Until then a second run refuses it,
 * because it holds rows.
 */
export async function restoreBackup(
  client: SupabaseClient,
  data: BackupData,
  confirm: () => Promise<boolean>,
): Promise<RestoreResult> {
  const before = await emptyProjectsLogin(client);
  if (isRefusal(before)) return before;
  if (!(await confirm())) return refused(NOT_CONFIRMED);

  const login = await emptyProjectsLogin(client);
  if (isRefusal(login)) return login;
  return writeAndCount(client, data, login.userId);
}
