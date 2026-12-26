import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { PGlite, Transaction } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  applyMigration,
  commitAs,
  createDatabaseBefore,
  createTestDatabase,
  insertLinkedRows,
  insertSavingsBalance,
  insertSplitRow,
  insertTransaction,
  insertTrip,
  insertUser,
  LOGGED_OUT,
  OTHER,
  OWNER,
  passwordOnly,
  runAs,
  schemaOf,
  SECRET_KEY,
  undoLinesIn,
  withMfa,
  type Session,
  type TestUser,
} from "./harness";

const MIGRATION = "20261227130000_delete_all_data.sql";

/** What a new table belongs to is a choice, so one on neither list fails the tests. */
const KEPT = ["accounts", "categories", "settings"];
const DELETED = [
  "budget_amounts",
  "fx_rates",
  "reimbursement_links",
  "rules",
  "savings_balances",
  "transaction_parts",
  "transactions",
  "trip_categories",
  "trips",
];

let template: PGlite;
/** A copy for each test, because a delete that goes through has to be a real one. */
let db: PGlite;

beforeAll(async () => {
  template = await createTestDatabase();
  for (const user of [OWNER, OTHER]) {
    for (const rows of [insertLinkedRows, insertTrip, insertSplitRow, insertSavingsBalance]) {
      await template.exec(rows(user));
    }
  }
}, 60_000);

afterAll(() => template.close());

beforeEach(async () => {
  db = (await template.clone()) as PGlite;
});

afterEach(() => db.close());

const deleteAll = (tx: Transaction) => tx.query("select public.delete_all_data()");

/** Every row a user has, by table, read past row-level security. */
async function rowsOf(user: TestUser): Promise<Record<string, unknown[]>> {
  const tables: Record<string, unknown[]> = {};
  for (const table of [...KEPT, ...DELETED]) {
    const { rows } = await db.query(
      `select to_jsonb(stored) as row from public.${table} as stored where user_id = $1 order by 1`,
      [user.id],
    );
    tables[table] = rows;
  }
  return tables;
}

const everything = async () => [await rowsOf(OWNER), await rowsOf(OTHER)];

describe("delete_all_data", () => {
  it("knows every table: each one is kept or deleted", async () => {
    const { rows } = await db.query<{ relname: string }>(
      "select relname from pg_class where relkind = 'r' and relnamespace = 'public'::regnamespace",
    );
    expect(rows.map(({ relname }) => relname).sort()).toEqual([...KEPT, ...DELETED].sort());
  });

  it("deletes the owner's data in every table, keeps the rest, and leaves the other user's rows alone", async () => {
    const [mine, theirs] = await everything();
    for (const table of [...KEPT, ...DELETED]) expect(mine[table], table).not.toEqual([]);

    await commitAs(db, withMfa(OWNER), deleteAll);

    const [left, theirsAfter] = await everything();
    for (const table of KEPT) expect(left[table], table).toEqual(mine[table]);
    for (const table of DELETED) expect(left[table], table).toEqual([]);
    expect(theirsAfter).toEqual(theirs);
  });

  it("leaves the owner able to import the same rows again", async () => {
    await commitAs(db, withMfa(OWNER), deleteAll);
    await commitAs(db, withMfa(OWNER), (tx) => tx.exec(insertTransaction(OWNER, "seeded")));

    expect((await rowsOf(OWNER)).transactions).toHaveLength(1);
  });

  it("does nothing, and doesn't fail, when there's nothing left to delete", async () => {
    await commitAs(db, withMfa(OWNER), deleteAll);
    const before = await everything();
    await commitAs(db, withMfa(OWNER), deleteAll);

    expect(await everything()).toEqual(before);
  });

  it.each<[string, Session, RegExp]>([
    ["logged out", LOGGED_OUT, /permission denied/],
    ["with a password only", passwordOnly(OWNER), /can't delete the data/],
  ])("fails loudly and deletes nothing %s", async (_name, session, reason) => {
    const before = await everything();
    await expect(commitAs(db, session, deleteAll)).rejects.toThrow(reason);
    expect(await everything()).toEqual(before);
  });

  it("deletes nobody's rows with the secret key, even with every right", async () => {
    await db.exec(`
      grant all on all tables in schema public to service_role;
      grant usage on schema auth to service_role;
      grant execute on all functions in schema auth to service_role;
      grant execute on function public.delete_all_data() to service_role`);
    const before = await everything();

    await expect(commitAs(db, SECRET_KEY, deleteAll)).rejects.toThrow(/can't delete the data/);
    // The same role with a user's ID in the request still isn't that user's session.
    await expect(
      commitAs(db, SECRET_KEY, async (tx) => {
        await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: OWNER.id })]);
        await deleteAll(tx);
      }),
    ).rejects.toThrow(/can't delete the data/);
    expect(await everything()).toEqual(before);
  });

  // In the order the function deletes, each with everything before it already gone.
  it.each(["transactions", "trips", "savings_balances", "rules", "budget_amounts", "fx_rates"])(
    "deletes nothing at all when %s can't be deleted",
    async (table) => {
      await db.exec(`
        create function public.stop() returns trigger language plpgsql as
          $$ begin raise exception 'SYNTHETIC FAILURE'; end $$;
        create trigger stop after delete on public.${table} for each row execute function public.stop()`);
      const before = await everything();

      await expect(commitAs(db, withMfa(OWNER), deleteAll)).rejects.toThrow(/SYNTHETIC FAILURE/);

      expect(await everything()).toEqual(before);
    },
  );

  it("runs as the caller, with an empty search path", async () => {
    const { rows } = await db.query("select prosecdef, proconfig from pg_proc where proname = 'delete_all_data'");
    expect(rows).toEqual([{ prosecdef: false, proconfig: ['search_path=""'] }]);
  });

  // Until the button is built, with its confirmation and its fresh code (#66). That
  // ticket replaces this test with one of the button's own.
  it("is called by nothing in the app", () => {
    const root = fileURLToPath(new URL("../..", import.meta.url));
    const code = ["app", "bench", "components", "features", "hooks", "lib", "sandbox", "scripts"].flatMap((folder) =>
      readdirSync(join(root, folder), { recursive: true, encoding: "utf8" })
        .filter((file) => /\.(tsx?|js|sh)$/.test(file))
        .map((file) => join(folder, file)),
    );
    expect(code.length).toBeGreaterThan(200);
    expect(code.filter((file) => readFileSync(join(root, file), "utf8").includes("delete_all_data"))).toEqual([]);
  });
});

describe("the backup dates", () => {
  const dates = (tx: Transaction) =>
    tx.query("select backup_attempted_at as tried, backup_succeeded_at as worked from public.settings");

  it("start out empty, and the owner can set each by itself", async () => {
    await runAs(db, withMfa(OWNER), async (tx) => {
      expect((await dates(tx)).rows).toEqual([{ tried: null, worked: null }]);
      await tx.exec("update public.settings set backup_attempted_at = '2026-12-26T18:00:00Z'");
      expect((await dates(tx)).rows).toEqual([{ tried: new Date("2026-12-26T18:00:00Z"), worked: null }]);
    });
  });

  it.each<[string, Session]>([
    ["another user", withMfa(OTHER)],
    ["the owner before the code", passwordOnly(OWNER)],
  ])("can't be set on the owner's row by %s", async (_name, session) => {
    const before = await rowsOf(OWNER);
    await commitAs(db, session, (tx) =>
      tx.query("update public.settings set backup_succeeded_at = now() where user_id = $1", [OWNER.id]),
    );
    expect(await rowsOf(OWNER)).toEqual(before);
  });
});

describe("the migration", { timeout: 30_000 }, () => {
  it("deletes and changes nothing by itself, and can be undone with its own lines", async () => {
    const own = await createDatabaseBefore(MIGRATION);
    const schema = await schemaOf(own);
    await own.exec(`${insertUser(OWNER)}; insert into public.settings (user_id) values ('${OWNER.id}')`);
    await own.exec(insertTrip(OWNER));
    const stored = async () =>
      (await own.query(`
        select to_jsonb(settings) - 'backup_attempted_at' - 'backup_succeeded_at' as row from public.settings
        union all select to_jsonb(transactions) from public.transactions
        union all select to_jsonb(trips) from public.trips`)).rows;
    const before = await stored();
    expect(before).toHaveLength(3);

    await applyMigration(own, MIGRATION);
    expect(await stored()).toEqual(before);

    await own.exec(undoLinesIn(MIGRATION));
    expect(await stored()).toEqual(before);
    expect(await schemaOf(own)).toEqual(schema);
    await own.close();
  });
});
