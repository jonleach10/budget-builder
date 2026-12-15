import type { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";
import { createTestDatabase, OTHER, OWNER } from "@/supabase/tests/harness";
import {
  HAS_SNAPSHOT_SQL,
  restoreSql,
  SNAPSHOT_FILES_SQL,
  SNAPSHOT_KEY_SQL,
  SNAPSHOT_SCHEMA,
  snapshotSql,
  sqlLiteral,
} from "./snapshotSql.ts";

/**
 * Q09's oracle: rows restored from the snapshot equal the rows the seed left,
 * table by table, run on PGlite against the real migrations. Auth's tables are
 * stand-ins shaped like the local stack's: authenticators that refer to users,
 * refresh tokens numbered by a sequence, the Auth server's own migration list,
 * and a table in another schema that refers to the users.
 */

const AUTH_STAND_INS = `
  create table auth.mfa_factors (id uuid primary key, user_id uuid not null references auth.users, secret text);
  create table auth.refresh_tokens (id bigserial primary key, user_id uuid references auth.users, token text);
  create table auth.schema_migrations (version text primary key);
  insert into auth.schema_migrations values ('20240101');
  create schema storage;
  create table storage.objects (id uuid primary key, owner uuid references auth.users);

  insert into auth.mfa_factors values ('00000000-0000-4000-8000-0000000000f1', '${OWNER.id}', 'SANDBOXSECRET');
  insert into auth.refresh_tokens (user_id, token) values ('${OWNER.id}', 'one'), ('${OWNER.id}', 'two');
`;

/** The tables a reader would compare, found without the snapshot's own SQL. */
const COMPARED = `
  select schemaname || '.' || tablename as name from pg_tables
  where schemaname in ('public', 'auth', 'storage') and tablename <> 'schema_migrations'
  order by 1
`;

/** Every row of every compared table, as JSON, in a fixed order: what "the same rows" means here. */
async function rowsOf(db: PGlite): Promise<Record<string, string[]>> {
  const tables = (await db.query<{ name: string }>(COMPARED)).rows.map(({ name }) => name);
  const rows: Record<string, string[]> = {};
  for (const name of tables) {
    const result = await db.query<{ row: string }>(`select to_jsonb(x)::text as row from ${name} x order by 1`);
    rows[name] = result.rows.map(({ row }) => row);
  }
  return rows;
}

async function lastRefreshTokenId(db: PGlite): Promise<string> {
  const result = await db.query<{ last_value: string }>("select last_value::text from auth.refresh_tokens_id_seq");
  return result.rows[0].last_value;
}

async function seeded(): Promise<PGlite> {
  const db = await createTestDatabase();
  await db.exec(AUTH_STAND_INS);
  return db;
}

/** What flows do between runs, and more: edits, deletes, inserts, a new user, a used sequence. */
const FLOWS_CHANGES = `
  delete from public.transactions where user_id = '${OWNER.id}';
  update public.categories set name = 'Renamed by a flow';
  update public.budget_amounts set amount_minor = amount_minor + 1, country = 'DE';
  insert into auth.users (id) values ('00000000-0000-4000-8000-0000000000c1');
  insert into public.settings (user_id) values ('00000000-0000-4000-8000-0000000000c1');
  delete from auth.mfa_factors;
  insert into auth.mfa_factors values ('00000000-0000-4000-8000-0000000000f2', '${OTHER.id}', 'ENROLLEDBYAFLOW');
  insert into auth.refresh_tokens (user_id, token) values ('${OWNER.id}', 'three'), ('${OWNER.id}', 'four');
  insert into storage.objects values ('00000000-0000-4000-8000-0000000000d1', '${OWNER.id}');
  insert into auth.schema_migrations values ('20990101');
`;

describe("the flows snapshot", () => {
  it("puts back every row, generated column and sequence the seed left, whatever the flows changed", async () => {
    const db = await seeded();
    const seed = await rowsOf(db);
    const seedSequence = await lastRefreshTokenId(db);
    expect(seed["public.transactions"].length).toBeGreaterThan(0);
    expect(seed["public.budget_amounts"][0]).toContain('"currency": "USD"');

    await db.exec(snapshotSql("key", []));
    await db.exec(FLOWS_CHANGES);
    expect(await rowsOf(db)).not.toEqual(seed);

    await db.exec(restoreSql());

    expect(await rowsOf(db)).toEqual(seed);
    expect(await lastRefreshTokenId(db)).toBe(seedSequence);
    const next = await db.query<{ id: string }>(
      `insert into auth.refresh_tokens (user_id, token) values ('${OWNER.id}', 'after') returning id::text`,
    );
    expect(next.rows[0].id).toBe(String(Number(seedSequence) + 1));
  });

  it("matches the seed's counts and checksums, which it checks on every restore", async () => {
    const db = await seeded();
    await db.exec(snapshotSql("key", []));
    await db.exec(FLOWS_CHANGES);
    await db.exec(restoreSql());

    const differences = await db.query(`
      select coalesce(e.relation, c.relation) from ${SNAPSHOT_SCHEMA}.expected e
      full join ${SNAPSHOT_SCHEMA}.checksums() c on c.relation = e.relation
      where e.row_count is distinct from c.row_count or e.checksum is distinct from c.checksum
    `);
    expect(differences.rows).toEqual([]);

    const covered = await db.query<{ relation: string }>(`select relation from ${SNAPSHOT_SCHEMA}.expected order by 1`);
    expect(covered.rows.map(({ relation }) => relation)).toEqual(
      expect.arrayContaining(["auth.mfa_factors", "auth.refresh_tokens", "auth.users", "public.transactions", "storage.objects"]),
    );
  });

  it("leaves the Auth server's migration list alone", async () => {
    const db = await seeded();
    await db.exec(snapshotSql("key", []));
    await db.exec(FLOWS_CHANGES);
    await db.exec(restoreSql());

    const versions = await db.query<{ version: string }>("select version from auth.schema_migrations order by 1");
    expect(versions.rows.map(({ version }) => version)).toEqual(["20240101", "20990101"]);
  });

  it("undoes the whole restore when the restored rows don't match the seed's", async () => {
    const db = await seeded();
    await db.exec(snapshotSql("key", []));
    await db.exec(`delete from ${SNAPSHOT_SCHEMA}.public__transactions`);
    await db.exec(FLOWS_CHANGES);
    const changed = await rowsOf(db);

    await expect(db.exec(restoreSql())).rejects.toThrow(/differ from the seed's in public\.transactions\./);
    expect(await rowsOf(db)).toEqual(changed);
  });

  it("refuses a snapshot taken before a table was added", async () => {
    const db = await seeded();
    await db.exec(snapshotSql("key", []));
    await db.exec("create table public.added_later (id int)");

    await expect(db.exec(restoreSql())).rejects.toThrow(/different tables/);
  });

  it("keeps the key, last, and the files the seed wrote", async () => {
    const db = await seeded();
    const has = async () => (await db.query<{ has: boolean }>(HAS_SNAPSHOT_SQL.replace(";", " as has;"))).rows[0].has;
    expect(await has()).toBe(false);

    await db.exec(snapshotSql("seed-key", [
      { path: "sandbox/.owner-totp", content: "ABC234" },
      { path: "sandbox/.second-user-totp", content: "it's quoted" },
    ]));

    expect(await has()).toBe(true);
    expect((await db.query<{ key: string }>(SNAPSHOT_KEY_SQL)).rows[0].key).toBe("seed-key");
    const files = await db.query<Record<string, string>>(SNAPSHOT_FILES_SQL);
    expect(files.rows.map((row) => Object.values(row)[0])).toEqual([
      "sandbox/.owner-totp\tABC234",
      "sandbox/.second-user-totp\tit's quoted",
    ]);
  });

  it("replaces an older snapshot whole", async () => {
    const db = await seeded();
    await db.exec(snapshotSql("old", []));
    await db.exec(FLOWS_CHANGES);
    const now = await rowsOf(db);
    await db.exec(snapshotSql("new", []));

    await db.exec(restoreSql());
    expect(await rowsOf(db)).toEqual(now);
    expect((await db.query<{ key: string }>(SNAPSHOT_KEY_SQL)).rows[0].key).toBe("new");
  });
});

describe("sqlLiteral", () => {
  it("doubles a quote", () => {
    expect(sqlLiteral("it's")).toBe("'it''s'");
  });
});
