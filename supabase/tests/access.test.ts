import { isDeepStrictEqual } from "node:util";
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import {
  applyMigration,
  createDatabaseBefore,
  createTestDatabase,
  insertLinkedRows,
  insertSavingsBalance,
  insertSplitRow,
  insertTransaction,
  insertTrip,
  insertUser,
  linkedIds,
  LOGGED_OUT,
  OTHER,
  OWNER,
  passwordOnly,
  runAs,
  schemaOf,
  tripIds,
  undoLinesIn,
  withMfa,
  type TestUser,
} from "./harness";

type TableCase = {
  name: string;
  insert: (user: TestUser) => string;
  /** A SET clause that session users are allowed to run, unless `locked`. */
  change: string;
  /** Clears what would stop a new row going in. */
  beforeInsert?: string;
  /** Clears what would stop the row being deleted. */
  beforeDelete?: string;
  /** No session may update a row, not even its owner's. */
  locked?: true;
  /** How many rows each user has here. One, unless it says otherwise. */
  rows?: number;
};

const TABLES: readonly TableCase[] = [
  {
    name: "accounts",
    insert: (user) => `insert into public.accounts
      (user_id, name, last_four, format, currency, country)
      values ('${user.id}', 'Savings', '2222', 'chase-bank', 'USD', 'US')`,
    change: "name = 'Changed'",
    beforeDelete: "delete from public.savings_balances; delete from public.transactions",
  },
  {
    name: "categories",
    insert: (user) => `insert into public.categories (user_id, name)
      values ('${user.id}', 'Dining')`,
    change: "position = 9",
    beforeDelete: "delete from public.transaction_parts",
  },
  {
    name: "transactions",
    insert: (user) => insertTransaction(user, "new-row"),
    change: "note = 'Changed'",
    rows: 6,
  },
  {
    name: "reimbursement_links",
    insert: (user) => {
      const { reimbursement, otherPayment } = linkedIds(user);
      return `insert into public.reimbursement_links
        (user_id, reimbursement_id, payment_id, amount_minor, currency, counted_minor, counted_currency)
        values ('${user.id}', '${reimbursement}', '${otherPayment}', 100, 'USD', 100, 'USD')`;
    },
    change: "amount_minor = 1, counted_minor = 1",
    locked: true,
  },
  {
    name: "transaction_parts",
    insert: (user) => `insert into public.transaction_parts
      (user_id, transaction_id, position, amount_minor, currency, type)
      values ('${user.id}', '${linkedIds(user).otherPayment}', 0, -100, 'USD', 'personal')`,
    change: "trip_category_id = null",
    rows: 2,
  },
  {
    name: "trips",
    insert: (user) => `insert into public.trips (user_id, name)
      values ('${user.id}', 'Synthetic Trip Two')`,
    change: "name = 'Changed'",
  },
  {
    name: "trip_categories",
    insert: (user) => `insert into public.trip_categories (user_id, trip_id, name)
      values ('${user.id}', '${tripIds(user).trip}', 'Food')`,
    change: "position = 9",
  },
  {
    name: "savings_balances",
    insert: (user) => `insert into public.savings_balances
      (user_id, account_id, balance_on, amount_minor, currency)
      values ('${user.id}', '${user.accountId}', '2026-11-01', -100, 'USD')`,
    change: "amount_minor = 1",
  },
  {
    name: "rules",
    insert: (user) => `insert into public.rules
      (user_id, match_on, value, type)
      values ('${user.id}', 'ppdId', '123', 'transfer')`,
    change: "position = 9",
  },
  {
    name: "budget_amounts",
    insert: (user) => `insert into public.budget_amounts
      (user_id, month, country, category_id, amount_minor)
      values ('${user.id}', '2026-11', 'US', '${user.categoryId}', 100)`,
    change: "amount_minor = 1",
  },
  {
    name: "fx_rates",
    insert: (user) => `insert into public.fx_rates
      (user_id, rate_date, base, quote, rate)
      values ('${user.id}', '2026-10-02', 'EUR', 'USD', '1.09')`,
    change: "rate = '2'",
  },
  {
    name: "settings",
    insert: (user) => `insert into public.settings (user_id)
      values ('${user.id}')`,
    change: "base_currency = 'EUR'",
    beforeInsert: "delete from public.settings",
  },
];

/** Tables where only some columns can be updated, and user_id isn't one. */
const OWNER_FIXED = ["accounts", "transactions", "transaction_parts"];

let db: PGlite;

beforeAll(async () => {
  db = await createTestDatabase();
  await db.exec(insertLinkedRows(OWNER));
  await db.exec(insertSavingsBalance(OWNER));
  await db.exec(insertSplitRow(OWNER));
  await db.exec(insertTrip(OWNER));
  await db.exec(insertLinkedRows(OTHER));
  await db.exec(insertSavingsBalance(OTHER));
  await db.exec(insertTrip(OTHER));
  await db.exec(insertSplitRow(OTHER));
}, 60_000);

describe("every table", () => {
  it("is covered by these tests", async () => {
    const { rows } = await db.query<{ relname: string }>(
      `select relname from pg_class
       where relkind = 'r' and relnamespace = 'public'::regnamespace
       order by relname`,
    );
    expect(rows.map((row) => row.relname)).toEqual(
      TABLES.map((table) => table.name).sort(),
    );
  });

  it("has row-level security on", async () => {
    const { rows } = await db.query<{ relname: string }>(
      `select relname from pg_class
       where relkind = 'r' and relnamespace = 'public'::regnamespace
         and not relrowsecurity`,
    );
    expect(rows).toEqual([]);
  });

  it("blocks deleting its user", async () => {
    const { rows } = await db.query<{ relname: string }>(
      `select relname from pg_class
       where relkind = 'r' and relnamespace = 'public'::regnamespace
         and oid not in (
           select conrelid from pg_constraint
           where contype = 'f'
             and confrelid = 'auth.users'::regclass
             and confdeltype = 'r'
         )`,
    );
    expect(rows).toEqual([]);
  });
});

describe.each(TABLES)("$name", (table) => {
  const rowsEach = table.rows ?? 1;
  const selectAll = `select user_id from public.${table.name}`;
  const updateAll = `update public.${table.name} set ${table.change}`;
  const deleteAll = `delete from public.${table.name}`;

  describe("logged out", () => {
    it.each([
      ["select", selectAll],
      ["insert", table.insert(OWNER)],
      ["update", updateAll],
      ["delete", deleteAll],
    ])("refuses %s", async (_action, sql) => {
      await expect(
        runAs(db, LOGGED_OUT, (tx) => tx.query(sql)),
      ).rejects.toThrow(/permission denied/);
    });
  });

  describe("another user's rows", () => {
    it("can't be read", async () => {
      const { rows } = await runAs(db, withMfa(OTHER), (tx) =>
        tx.query<{ user_id: string }>(selectAll),
      );
      expect(rows).toEqual(Array(rowsEach).fill({ user_id: OTHER.id }));
    });

    it("can't be inserted", async () => {
      await expect(
        runAs(db, withMfa(OTHER), (tx) => tx.exec(table.insert(OWNER))),
      ).rejects.toThrow(/row-level security/);
    });

    it.skipIf(table.locked)("can't be changed", async () => {
      const { affectedRows } = await runAs(db, withMfa(OTHER), (tx) =>
        tx.query(`${updateAll} where user_id = '${OWNER.id}'`),
      );
      expect(affectedRows).toBe(0);
    });

    it("can't be deleted", async () => {
      const { affectedRows } = await runAs(db, withMfa(OTHER), (tx) =>
        tx.query(`${deleteAll} where user_id = '${OWNER.id}'`),
      );
      expect(affectedRows).toBe(0);
    });
  });

  describe("a password-only session", () => {
    it("reads nothing, even of its own rows", async () => {
      const { rows } = await runAs(db, passwordOnly(OWNER), (tx) =>
        tx.query(selectAll),
      );
      expect(rows).toEqual([]);
    });

    it("can't insert", async () => {
      await expect(
        runAs(db, passwordOnly(OWNER), (tx) => tx.exec(table.insert(OWNER))),
      ).rejects.toThrow(/row-level security/);
    });

    it.skipIf(table.locked)("changes nothing", async () => {
      const { affectedRows } = await runAs(db, passwordOnly(OWNER), (tx) =>
        tx.query(updateAll),
      );
      expect(affectedRows).toBe(0);
    });

    it("deletes nothing", async () => {
      const { affectedRows } = await runAs(db, passwordOnly(OWNER), (tx) =>
        tx.query(deleteAll),
      );
      expect(affectedRows).toBe(0);
    });
  });

  describe("the owner with MFA", () => {
    it("reads their own row", async () => {
      const { rows } = await runAs(db, withMfa(OWNER), (tx) =>
        tx.query<{ user_id: string }>(selectAll),
      );
      expect(rows).toEqual(Array(rowsEach).fill({ user_id: OWNER.id }));
    });

    it("inserts", async () => {
      const count = await runAs(db, withMfa(OWNER), async (tx) => {
        if (table.beforeInsert) await tx.exec(table.beforeInsert);
        await tx.exec(table.insert(OWNER));
        const { rows } = await tx.query(selectAll);
        return rows.length;
      });
      expect(count).toBeGreaterThan(0);
    });

    it.runIf(table.locked)("can't change a row, and neither can anyone else", async () => {
      for (const session of [withMfa(OWNER), withMfa(OTHER), passwordOnly(OWNER)]) {
        await expect(runAs(db, session, (tx) => tx.query(updateAll))).rejects.toThrow(/permission denied/);
      }
    });

    it.skipIf(table.locked)("changes their own row", async () => {
      const { affectedRows } = await runAs(db, withMfa(OWNER), (tx) =>
        tx.query(updateAll),
      );
      expect(affectedRows).toBe(rowsEach);
    });

    it("deletes their own row", async () => {
      const affected = await runAs(db, withMfa(OWNER), async (tx) => {
        if (table.beforeDelete) await tx.exec(table.beforeDelete);
        const { affectedRows } = await tx.query(deleteAll);
        return affectedRows;
      });
      expect(affected).toBe(rowsEach);
    });
  });
});

describe("user_id", () => {
  it("defaults to the session's user", async () => {
    const { rows } = await runAs(db, withMfa(OWNER), (tx) =>
      tx.query<{ user_id: string }>(
        "insert into public.categories (name) values ('Travel') returning user_id",
      ),
    );
    expect(rows).toEqual([{ user_id: OWNER.id }]);
  });

  // On the others, the owner can't update this column at all.
  it.each(TABLES.filter(({ name, locked }) => !locked && !OWNER_FIXED.includes(name)))(
    "can't be moved to another user on $name",
    async (table) => {
      await expect(
        runAs(db, withMfa(OWNER), (tx) =>
          tx.query(`update public.${table.name} set user_id = '${OTHER.id}'`),
        ),
      ).rejects.toThrow(/row-level security/);
    },
  );
});

// An import finds an account by these, so a changed one would orphan its rows.
describe("a stored account", () => {
  it("can be renamed", async () => {
    const { rows } = await runAs(db, withMfa(OWNER), (tx) =>
      tx.query("update public.accounts set name = 'Renamed' returning name"),
    );
    expect(rows).toEqual([{ name: "Renamed" }]);
  });

  it("allows an update of its name, and of no other column", async () => {
    const { rows } = await db.query<{ column_name: string; allowed: boolean }>(
      `select column_name,
              has_column_privilege('authenticated', 'public.accounts', column_name, 'update') as allowed
       from information_schema.columns
       where table_schema = 'public' and table_name = 'accounts'`,
    );
    expect(rows.length).toBeGreaterThan(1);
    expect(rows.filter(({ allowed }) => allowed)).toEqual([{ column_name: "name", allowed: true }]);
  });

  it.each([
    ["format", "format = 'chase-card'"],
    ["currency", "currency = 'EUR'"],
    ["country", "country = 'DE'"],
    ["savings flag", "is_savings = true"],
    ["last four digits", "last_four = '9999'"],
    ["owner", `user_id = '${OTHER.id}'`],
  ])("keeps its %s", async (_name, change) => {
    await expect(
      runAs(db, withMfa(OWNER), (tx) => tx.query(`update public.accounts set ${change}`)),
    ).rejects.toThrow(/permission denied/);
  });

  it("isn't changed by the migrations that hold this, and neither are its rows", { timeout: 30_000 }, async () => {
    const [renameOnly, hiddenPairs] = [
      "20261226150000_accounts_rename_only.sql",
      "20261226150100_hidden_rows_stay_unpaired.sql",
    ];
    const older = await createDatabaseBefore(renameOnly);
    await older.exec(`
      insert into auth.users (id) values ('${OWNER.id}');
      insert into public.accounts (id, user_id, name, last_four, format, currency, country)
        values ('${OWNER.accountId}', '${OWNER.id}', 'Checking', '1111', 'chase-bank', 'USD', 'US');
      ${insertTransaction(OWNER, "stored", { hidden: "true" })};
    `);
    const stored = async () => [
      (await older.query("select * from public.accounts")).rows,
      (await older.query("select * from public.transactions")).rows,
    ];
    const before = await stored();
    expect(before.map(({ length }) => length)).toEqual([1, 1]);

    await applyMigration(older, renameOnly);
    await applyMigration(older, hiddenPairs);

    expect(await stored()).toEqual(before);
    await expect(
      runAs(older, withMfa(OWNER), (tx) => tx.query("update public.accounts set currency = 'EUR'")),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("a new transaction", () => {
  const MIGRATION = "20270101130000_rows_need_a_visible_account.sql";
  const inOwnersAccount = (fingerprint: string) =>
    insertTransaction(OTHER, fingerprint, { account_id: `'${OWNER.accountId}'` });

  it.each([
    ["a new row", inOwnersAccount("new-row")],
    ["a stored row", inOwnersAccount("seeded")],
    ["a new row, skipping duplicates", `${inOwnersAccount("new-row")} on conflict do nothing`],
    ["a stored row, skipping duplicates", `${inOwnersAccount("seeded")} on conflict do nothing`],
    [
      "a stored row, changing it instead",
      `${inOwnersAccount("seeded")} on conflict (account_id, fingerprint) do update set note = 'x'`,
    ],
  ])("is refused by the same rule in another user's account: %s", async (_name, sql) => {
    await expect(runAs(db, withMfa(OTHER), (tx) => tx.query(sql))).rejects.toThrow(
      'new row violates row-level security policy "account_is_visible" for table "transactions"',
    );
  });

  it("is refused in an account that doesn't exist", async () => {
    const nowhere = insertTransaction(OWNER, "new-row", { account_id: "gen_random_uuid()" });
    await expect(runAs(db, withMfa(OWNER), (tx) => tx.query(nowhere))).rejects.toThrow(/"account_is_visible"/);
  });

  it("goes in when its account was added just before, in the same transaction", async () => {
    const { affectedRows } = await runAs(db, withMfa(OWNER), async (tx) => {
      const { rows } = await tx.query<{ id: string }>(`insert into public.accounts
        (name, last_four, format, currency, country)
        values ('New', '3333', 'chase-bank', 'USD', 'US') returning id`);
      return tx.query(insertTransaction(OWNER, "new-row", { account_id: `'${rows[0].id}'` }));
    });
    expect(affectedRows).toBe(1);
  });

  it("is all the migration changes, and its own line undoes it", { timeout: 30_000 }, async () => {
    const older = await createDatabaseBefore(MIGRATION);
    await older.exec(`${insertUser(OWNER)}; ${insertTransaction(OWNER, "stored")}`);
    const stored = async () => (await older.query("select * from public.transactions")).rows;
    const [schema, rows] = [await schemaOf(older), await stored()];
    expect(rows).toHaveLength(1);

    await applyMigration(older, MIGRATION);
    const added = (await schemaOf(older)).filter((line) => !schema.some((old) => isDeepStrictEqual(old, line)));
    expect(added).toEqual([
      {
        on_table: "transactions",
        name: "account_is_visible",
        what: expect.stringMatching(/^falsea\{authenticated\}\|\(account_id IN \( SELECT accounts\.id\s+FROM accounts\)/),
      },
    ]);
    expect(await stored()).toEqual(rows);

    await older.exec(undoLinesIn(MIGRATION));
    expect(await schemaOf(older)).toEqual(schema);
    expect(await stored()).toEqual(rows);
    await older.close();
  });
});
