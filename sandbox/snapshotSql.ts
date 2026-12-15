/**
 * The SQL that copies the seeded sandbox once and puts it back before each
 * flows run, in place of a database reset and a reseed through the import.
 * It covers every table in public and auth, and any table that refers to one,
 * so the fake users, their authenticators and sessions come back with their
 * rows. Pure strings, so a test can run them on PGlite against the real
 * migrations.
 */

export const SNAPSHOT_SCHEMA = "sandbox_snapshot";

/**
 * The tables a restore puts back: every table in public and auth, except the
 * Auth server's own migration list, and every table with a foreign key to
 * one, so the truncate that empties them all at once can't be refused.
 */
const RESTORED_TABLES = `
  with recursive restored(oid) as (
    select c.oid
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where c.relkind in ('r', 'p')
      and not c.relispartition
      and n.nspname in ('public', 'auth')
      and not (n.nspname = 'auth' and c.relname = 'schema_migrations')
    union
    select f.conrelid
    from pg_constraint f
    join restored on f.confrelid = restored.oid
    where f.contype = 'f'
  )
  select n.nspname::text as schema_name, c.relname::text as table_name
  from restored
  join pg_class c on c.oid = restored.oid
  join pg_namespace n on n.oid = c.relnamespace
  where not c.relispartition
    and n.nspname not in ('${SNAPSHOT_SCHEMA}', 'bench_snapshot')
`;

/** A text value as an SQL literal. */
export function sqlLiteral(text: string): string {
  return `'${text.replaceAll("'", "''")}'`;
}

export type SnapshotFile = { path: string; content: string };

/**
 * Copies the restored tables and their sequences into the snapshot schema,
 * with each table's row count and checksum as the seed left it, the key that
 * says which code and day the rows came from, and the files the seed wrote
 * outside the database (the fake users' TOTP secrets).
 */
export function snapshotSql(key: string, files: readonly SnapshotFile[]): string {
  const fileRows = files.map(({ path, content }) => `(${sqlLiteral(path)}, ${sqlLiteral(content)})`);
  return `
    drop schema if exists ${SNAPSHOT_SCHEMA} cascade;
    create schema ${SNAPSHOT_SCHEMA};

    create table ${SNAPSHOT_SCHEMA}.tables as
      select schema_name, table_name, schema_name || '__' || table_name as copy_name
      from (${RESTORED_TABLES}) restored;

    create table ${SNAPSHOT_SCHEMA}.sequences as
      select schemaname::text as schema_name, sequencename::text as sequence_name, start_value, last_value
      from pg_sequences
      where schemaname in ('public', 'auth');

    -- Each restored table's rows, as a count and an md5 of every row's text in order.
    create function ${SNAPSHOT_SCHEMA}.checksums()
    returns table (relation text, row_count bigint, checksum text)
    language plpgsql as $fn$
    declare r record;
    begin
      for r in select t.schema_name, t.table_name from ${SNAPSHOT_SCHEMA}.tables t order by 1, 2 loop
        relation := r.schema_name || '.' || r.table_name;
        execute format(
          'select count(*), md5(coalesce(string_agg(x::text, chr(10) order by x::text), %L)) from %I.%I x',
          '', r.schema_name, r.table_name
        ) into row_count, checksum;
        return next;
      end loop;
    end $fn$;

    do $do$
    declare r record;
    begin
      for r in select * from ${SNAPSHOT_SCHEMA}.tables loop
        execute format('create table ${SNAPSHOT_SCHEMA}.%I as table %I.%I', r.copy_name, r.schema_name, r.table_name);
      end loop;
    end $do$;

    create table ${SNAPSHOT_SCHEMA}.expected as select * from ${SNAPSHOT_SCHEMA}.checksums();

    create table ${SNAPSHOT_SCHEMA}.files (path text primary key, content text not null);
    ${fileRows.length > 0 ? `insert into ${SNAPSHOT_SCHEMA}.files (path, content) values ${fileRows.join(", ")};` : ""}

    -- Last, so a snapshot that failed part way has no key and is never restored.
    create table ${SNAPSHOT_SCHEMA}.meta as select ${sqlLiteral(key)}::text as key, now() as taken_at;
  `;
}

/**
 * Puts the snapshot's rows and sequences back in one transaction, then checks
 * every table's count and checksum against the seed's, and undoes the lot if
 * any differs. Triggers and foreign keys are off while it copies, since the
 * rows were consistent when copied, and a generated column computes itself.
 * Then the tables are analyzed, so the planner sees the seed's statistics.
 * Needs a superuser, which supabase_admin is on the local stack.
 */
export function restoreSql(): string {
  return `
    do $do$
    declare r record; cols text; list text; mismatch text;
    begin
      perform set_config('session_replication_role', 'replica', true);

      if exists (
        (select schema_name, table_name from (${RESTORED_TABLES}) restored
         except select schema_name, table_name from ${SNAPSHOT_SCHEMA}.tables)
        union all
        (select schema_name, table_name from ${SNAPSHOT_SCHEMA}.tables
         except select schema_name, table_name from (${RESTORED_TABLES}) restored)
      ) then
        raise exception 'The snapshot holds different tables from the database.';
      end if;

      select string_agg(format('%I.%I', schema_name, table_name), ', ') into list from ${SNAPSHOT_SCHEMA}.tables;
      execute 'truncate ' || list;

      for r in select * from ${SNAPSHOT_SCHEMA}.tables loop
        select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into cols
          from information_schema.columns
          where table_schema = r.schema_name and table_name = r.table_name and is_generated = 'NEVER';
        execute format(
          'insert into %I.%I (%s) overriding system value select %s from ${SNAPSHOT_SCHEMA}.%I',
          r.schema_name, r.table_name, cols, cols, r.copy_name
        );
      end loop;

      for r in select * from ${SNAPSHOT_SCHEMA}.sequences loop
        perform setval(
          format('%I.%I', r.schema_name, r.sequence_name)::regclass,
          coalesce(r.last_value, r.start_value),
          r.last_value is not null
        );
      end loop;

      select string_agg(coalesce(e.relation, c.relation), ', ' order by coalesce(e.relation, c.relation)) into mismatch
        from ${SNAPSHOT_SCHEMA}.expected e
        full join ${SNAPSHOT_SCHEMA}.checksums() c on c.relation = e.relation
        where e.row_count is distinct from c.row_count or e.checksum is distinct from c.checksum;
      if mismatch is not null then
        raise exception 'The restored rows differ from the seed''s in %.', mismatch;
      end if;
    end $do$;
    analyze;
  `;
}

/** Whether a snapshot exists: 't' or 'f'. */
export const HAS_SNAPSHOT_SQL = `select to_regclass('${SNAPSHOT_SCHEMA}.meta') is not null;`;

export const SNAPSHOT_KEY_SQL = `select key from ${SNAPSHOT_SCHEMA}.meta;`;

/** One line a file: its path, a tab, its content. */
export const SNAPSHOT_FILES_SQL = `select path || chr(9) || content from ${SNAPSHOT_SCHEMA}.files order by path;`;
