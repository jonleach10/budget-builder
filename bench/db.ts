import { execFileSync } from "node:child_process";
import { OWNER } from "../sandbox/users.ts";
import { parseAccessLog, parsePgStats, type ApiCall, type RoleStats } from "./apiLog.ts";

/**
 * The benchmark's reach into the local stack, through `docker exec` on the
 * sandbox's own containers, which only exist on this machine. Nothing here can
 * reach hosted. It snapshots the seeded rows so each timed action starts from
 * the same rows, and reads the database's and the gateway's own counters.
 */

const PROJECT = "budget-builder-sandbox";
export const DB_CONTAINER = `supabase_db_${PROJECT}`;
export const API_CONTAINER = `supabase_kong_${PROJECT}`;

const SNAPSHOT_SCHEMA = "bench_snapshot";

/**
 * The restore turns triggers off for its copy, which only the local stack's
 * superuser, supabase_admin, may do. Everything else runs as postgres.
 */
function psql(sql: string, user: "postgres" | "supabase_admin" = "postgres"): string {
  return execFileSync(
    "docker",
    ["exec", DB_CONTAINER, "psql", "-U", user, "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-Atq", "-c", sql],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 },
  );
}

/** Copies every table in public, after the seed, to restore before each run. */
export function snapshotRows(): void {
  psql(`
    create schema if not exists ${SNAPSHOT_SCHEMA};
    do $$
    declare t text;
    begin
      for t in select tablename from pg_tables where schemaname = 'public' loop
        execute format('drop table if exists ${SNAPSHOT_SCHEMA}.%I', t);
        execute format('create table ${SNAPSHOT_SCHEMA}.%I as table public.%I', t, t);
      end loop;
    end $$;
  `, "supabase_admin");
}

/**
 * Puts public's rows back as the snapshot holds them. Triggers and foreign keys
 * are off while it copies, since the rows were consistent when copied, and a
 * generated column is left to compute itself. Then the tables are analyzed, so
 * the planner sees the same statistics every run.
 */
export function restoreRows(): void {
  psql(`
    do $$
    declare t text; cols text; list text;
    begin
      perform set_config('session_replication_role', 'replica', true);
      select string_agg(format('public.%I', tablename), ', ') into list
        from pg_tables where schemaname = 'public';
      execute 'truncate ' || list;
      for t in select tablename from pg_tables where schemaname = 'public' loop
        select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into cols
          from information_schema.columns
          where table_schema = 'public' and table_name = t and is_generated = 'NEVER';
        execute format('insert into public.%I (%s) select %s from ${SNAPSHOT_SCHEMA}.%I', t, cols, cols, t);
      end loop;
    end $$;
    analyze;
  `, "supabase_admin");
}

export function resetQueryStats(): void {
  psql("select extensions.pg_stat_statements_reset();");
}

/** Statements and time per role since the last reset, leaving out this reader's own. */
export function readQueryStats(): Record<string, RoleStats> {
  return parsePgStats(
    psql(`
      select r.rolname, sum(s.calls), round(sum(s.total_exec_time)::numeric, 3)
      from extensions.pg_stat_statements s
      join pg_roles r on r.oid = s.userid
      where s.query not ilike '%pg_stat_statements%'
      group by r.rolname order by r.rolname;
    `),
  );
}

export function pgStatStatementsAvailable(): boolean {
  try {
    return psql("select count(*) from pg_extension where extname = 'pg_stat_statements';").trim() === "1";
  } catch {
    return false;
  }
}

/** How many lines the gateway's access log holds, to read only the ones after it. */
function apiLog(): string {
  return execFileSync("docker", ["logs", API_CONTAINER], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
    maxBuffer: 256 * 1024 * 1024,
  });
}

export function apiLogMark(): number {
  return apiLog().split("\n").length;
}

export function apiCallsSince(mark: number): ApiCall[] {
  return parseAccessLog(apiLog().split("\n").slice(mark - 1).join("\n"));
}

/**
 * The benchmark signs in as the fake owner, so counts and IDs are the owner's
 * alone. The seed gives other made-up users rows too, with the same account names.
 */
const OWNER_ID = `(select id from auth.users where email = '${OWNER.email}')`;

/** Row counts of the tables a reader cares about, for the result's data section. */
export function rowCounts(): Record<string, number> {
  const mine = `where user_id = ${OWNER_ID}`;
  const text = psql(`
    select 'transactions', count(*) from public.transactions ${mine}
    union all select 'accounts', count(*) from public.accounts ${mine}
    union all select 'categories', count(*) from public.categories ${mine}
    union all select 'rules', count(*) from public.rules ${mine}
    union all select 'budget_amounts', count(*) from public.budget_amounts ${mine}
    union all select 'fx_rates', count(*) from public.fx_rates
    union all select 'months_with_rows', count(distinct date_trunc('month', posted_on)) from public.transactions ${mine}
    union all select 'all_users_transactions', count(*) from public.transactions;
  `);
  return Object.fromEntries(
    text
      .trim()
      .split("\n")
      .map((line) => line.split("|"))
      .map(([name, count]) => [name, Number(count)]),
  );
}

/** The seeded accounts' IDs by name, for the Account page's addresses. */
export function accountIds(): Record<string, string> {
  const text = psql(`select name, id from public.accounts where user_id = ${OWNER_ID} order by name;`);
  return Object.fromEntries(
    text
      .trim()
      .split("\n")
      .map((line) => line.split("|") as [string, string]),
  );
}
