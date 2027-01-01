import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite, type Transaction } from "@electric-sql/pglite";

const MIGRATIONS_DIR = fileURLToPath(new URL("../migrations", import.meta.url));

/**
 * Stands in for what a Supabase project already has. The default privileges
 * matter: they grant every new table to anon, so a test can only prove the
 * migration takes that access away if the stand-in hands it out first.
 */
const SUPABASE_STAND_IN = `
  create role anon nologin noinherit;
  create role authenticated nologin noinherit;
  -- What a secret key runs as. It gets no tables here, because a new Supabase
  -- project may give it none (docs/restore.md has the owner grant them).
  create role service_role nologin noinherit bypassrls;

  create schema auth;
  create table auth.users (id uuid primary key);

  create function auth.jwt() returns jsonb language sql stable as $$
    select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
  $$;
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(auth.jwt() ->> 'sub', '')::uuid
  $$;

  grant usage on schema auth to anon, authenticated;
  grant usage on schema public to anon, authenticated, service_role;
  grant execute on all functions in schema auth to anon, authenticated;
  alter default privileges in schema public
    grant all on tables to anon, authenticated;
`;

export type TestUser = { id: string; accountId: string; categoryId: string };

export const OWNER: TestUser = {
  id: "00000000-0000-4000-8000-00000000000a",
  accountId: "00000000-0000-4000-8000-0000000000a1",
  categoryId: "00000000-0000-4000-8000-0000000000a2",
};

export const OTHER: TestUser = {
  id: "00000000-0000-4000-8000-00000000000b",
  accountId: "00000000-0000-4000-8000-0000000000b1",
  categoryId: "00000000-0000-4000-8000-0000000000b2",
};

/** Values for a row a bank statement could produce. All of them are synthetic. */
export function insertTransaction(
  user: TestUser,
  fingerprint: string,
  extra: Readonly<Record<string, string>> = {},
): string {
  const values: Record<string, string> = {
    user_id: `'${user.id}'`,
    account_id: `'${user.accountId}'`,
    fingerprint: `'${fingerprint}'`,
    posted_on: "'2026-10-01'",
    amount_minor: "-1250",
    currency: "'USD'",
    description: "'SYNTHETIC SHOP'",
    base_amount_minor: "-1250",
    base_currency: "'USD'",
    base_rate: "'1'",
    ...extra,
  };
  return `insert into public.transactions (${Object.keys(values).join(", ")})
    values (${Object.values(values).join(", ")})`;
}

/** The IDs of a payment, the money that came back for it, and a second payment. */
export function linkedIds(user: TestUser) {
  const id = (last: string) => `${user.accountId.slice(0, -1)}${last}`;
  return { payment: id("4"), reimbursement: id("5"), otherPayment: id("6") };
}

/** A $12.50 payment with $5.00 paid back and linked, and a payment with no link. */
export function insertLinkedRows(user: TestUser): string {
  const { payment, reimbursement, otherPayment } = linkedIds(user);
  return `
    ${insertTransaction(user, "payment", { id: `'${payment}'`, type: "'spending'" })};
    ${insertTransaction(user, "other-payment", { id: `'${otherPayment}'`, type: "'spending'" })};
    ${insertTransaction(user, "reimbursement", {
      id: `'${reimbursement}'`,
      type: "'reimbursement'",
      amount_minor: "500",
      base_amount_minor: "500",
    })};
    insert into public.reimbursement_links
      (user_id, reimbursement_id, payment_id, amount_minor, currency, counted_minor, counted_currency)
      values ('${user.id}', '${reimbursement}', '${payment}', 500, 'USD', 500, 'USD')`;
}

export const splitIdOf = (user: TestUser) => `${user.accountId.slice(0, -1)}7`;

/** A $12.50 payment split into $10.00 of the seeded category and $2.50 Personal. */
export function insertSplitRow(user: TestUser): string {
  const splitId = splitIdOf(user);
  return `
    ${insertTransaction(user, "split", { id: `'${splitId}'`, type: "'split'" })};
    insert into public.transaction_parts
      (user_id, transaction_id, position, amount_minor, currency, type, category_id, note)
      values
        ('${user.id}', '${splitId}', 0, -1000, 'USD', 'spending', '${user.categoryId}', 'Dish soap'),
        ('${user.id}', '${splitId}', 1, -250, 'USD', 'personal', null, null)`;
}

/** The IDs of a trip, its one category and a row in it. */
export function tripIds(user: TestUser) {
  const id = (last: string) => `${user.accountId.slice(0, -1)}${last}`;
  return { trip: id("8"), category: id("9"), row: id("3") };
}

/** A trip with one planned category, and a $12.50 payment in it. */
export function insertTrip(user: TestUser): string {
  const { trip, category, row } = tripIds(user);
  return `
    insert into public.trips (id, user_id, name) values ('${trip}', '${user.id}', 'Synthetic Trip');
    insert into public.trip_categories (id, user_id, trip_id, name, planned_minor)
      values ('${category}', '${user.id}', '${trip}', 'Lodging', 60000);
    ${insertTransaction(user, "in-trip", {
      id: `'${row}'`,
      type: "'spending'",
      trip_id: `'${trip}'`,
      trip_category_id: `'${category}'`,
    })}`;
}

/** $1,234.56 on the seeded account at the end of October 1. */
export function insertSavingsBalance(user: TestUser): string {
  return `insert into public.savings_balances (user_id, account_id, balance_on, amount_minor, currency)
    values ('${user.id}', '${user.accountId}', '2026-10-01', 123456, 'USD')`;
}

/** A login with one account and one category, for a schema stopped part way. */
export function insertUser(user: TestUser): string {
  return `
    insert into auth.users (id) values ('${user.id}');
    insert into public.accounts (id, user_id, name, last_four, format, currency, country)
      values ('${user.accountId}', '${user.id}', 'Checking', '1111', 'chase-bank', 'USD', 'US');
    insert into public.categories (id, user_id, name)
      values ('${user.categoryId}', '${user.id}', 'Groceries')`;
}

function seedUser(user: TestUser): string {
  return `
    ${insertUser(user)};
    ${insertTransaction(user, "seeded")};
    insert into public.rules (user_id, match_on, value, category_id)
      values ('${user.id}', 'descriptionContains', 'SYNTHETIC', '${user.categoryId}');
    insert into public.budget_amounts (user_id, month, country, category_id, amount_minor)
      values ('${user.id}', '2026-10', 'US', '${user.categoryId}', 50000);
    insert into public.fx_rates (user_id, rate_date, base, quote, rate)
      values ('${user.id}', '2026-10-01', 'EUR', 'USD', '1.08');
    insert into public.settings (user_id) values ('${user.id}');
  `;
}

/** The real migration files, oldest first. */
export function migrationFiles(): string[] {
  return readdirSync(MIGRATIONS_DIR).sort();
}

/** Runs one real migration file, for tests that stop the schema part way. */
export async function applyMigration(db: PGlite, file: string): Promise<void> {
  await db.exec(readFileSync(join(MIGRATIONS_DIR, file), "utf8"));
}

/**
 * Builds an empty database from the migrations that sort before `file`, so a
 * test can seed rows and then watch that migration change them.
 */
export async function createDatabaseBefore(file: string): Promise<PGlite> {
  const db = await PGlite.create();
  await db.exec(SUPABASE_STAND_IN);
  for (const earlier of migrationFiles().filter((name) => name < file)) {
    await applyMigration(db, earlier);
  }
  return db;
}

/** Builds a new project as the owner first finds it: every migration run, no rows. */
export async function createEmptyDatabase(): Promise<PGlite> {
  const db = await PGlite.create();
  await db.exec(SUPABASE_STAND_IN);

  for (const file of migrationFiles()) {
    await applyMigration(db, file);
  }
  return db;
}

async function buildTestDatabase(): Promise<PGlite> {
  const db = await createEmptyDatabase();
  await db.exec(seedUser(OWNER));
  await db.exec(seedUser(OTHER));
  return db;
}

/**
 * Built once per test worker and never handed out, so no test can change it.
 * Every database a test gets is a copy of it.
 */
let template: Promise<PGlite> | undefined;

/**
 * Builds a database from the real migration files, with one user and a rival.
 * Each call gives a new database of its own, copied from one migrated and
 * seeded template, which costs about a fifth of migrating again.
 */
export async function createTestDatabase(): Promise<PGlite> {
  template ??= buildTestDatabase();
  // `clone` is typed as the interface, but it makes a PGlite like the template.
  return (await (await template).clone()) as PGlite;
}

export type Session =
  | { role: "anon" }
  | { role: "service_role" }
  | { role: "authenticated"; user: TestUser; aal: "aal1" | "aal2" };

export const LOGGED_OUT: Session = { role: "anon" };

/** A request made with the project's secret key. */
export const SECRET_KEY: Session = { role: "service_role" };

export function withMfa(user: TestUser): Session {
  return { role: "authenticated", user, aal: "aal2" };
}

export function passwordOnly(user: TestUser): Session {
  return { role: "authenticated", user, aal: "aal1" };
}

function claimsOf(session: Session): string {
  if (session.role !== "authenticated") return JSON.stringify({ role: session.role });
  return JSON.stringify({
    role: session.role,
    sub: session.user.id,
    aal: session.aal,
  });
}

async function startSession(tx: Transaction, session: Session): Promise<void> {
  await tx.query("select set_config('request.jwt.claims', $1, true)", [
    claimsOf(session),
  ]);
  await tx.exec(`set local role ${session.role}`);
}

/** Runs work as a session, then rolls back, so tests can't affect each other. */
export async function runAs<T>(
  db: PGlite,
  session: Session,
  work: (tx: Transaction) => Promise<T>,
): Promise<T> {
  let result: T | undefined;
  await db.transaction(async (tx) => {
    await startSession(tx, session);
    result = await work(tx);
    await tx.rollback();
  });
  return result as T;
}

/**
 * Runs work as a session in its own transaction, as the app's calls run. It
 * commits unless the work throws, so a test that uses it needs its own database.
 */
export async function commitAs<T>(
  db: PGlite,
  session: Session,
  work: (tx: Transaction) => Promise<T>,
): Promise<T> {
  let result: T | undefined;
  await db.transaction(async (tx) => {
    await startSession(tx, session);
    result = await work(tx);
  });
  return result as T;
}

/** Every table, column, rule, policy, trigger, function and right the app's schema has, as text. */
export async function schemaOf(db: PGlite): Promise<unknown[]> {
  const { rows } = await db.query(`
    select conrelid::regclass::text as on_table, conname as name, pg_get_constraintdef(oid) as what
      from pg_constraint where connamespace = 'public'::regnamespace
    union all
    select attrelid::regclass::text, attname, format_type(atttypid, atttypmod) || attnotnull || coalesce(attacl::text, '')
      from pg_attribute join pg_class on pg_class.oid = attrelid
      where relnamespace = 'public'::regnamespace and relkind = 'r' and attnum > 0 and not attisdropped
    union all
    select polrelid::regclass::text, polname, polpermissive || polcmd::text || polroles::regrole[]::text
      || coalesce(pg_get_expr(polqual, polrelid), '') || '|' || coalesce(pg_get_expr(polwithcheck, polrelid), '') from pg_policy
    union all
    select tgrelid::regclass::text, tgname, pg_get_triggerdef(oid) from pg_trigger where not tgisinternal
    union all
    select 'function', proname, pg_get_functiondef(oid) || coalesce(proacl::text, '')
      from pg_proc where pronamespace = 'public'::regnamespace and prokind = 'f'
    union all
    select 'table', relname, coalesce(relacl::text, '') || relrowsecurity
      from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'i')
    order by 1, 2, 3`);
  return rows;
}

/** The lines a migration's own comment gives to undo it. */
export function undoLinesIn(file: string): string {
  const text = readFileSync(join(MIGRATIONS_DIR, file), "utf8");
  return [...text.matchAll(/^-- undo: (.*)$/gm)].map(([, line]) => line).join("\n");
}
