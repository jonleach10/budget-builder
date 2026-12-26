import { readFileSync } from "node:fs";
import type { PGlite, Transaction } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  applyMigration,
  commitAs,
  createDatabaseBefore,
  createTestDatabase,
  insertTransaction,
  LOGGED_OUT,
  OTHER,
  OWNER,
  passwordOnly,
  runAs,
  withMfa,
} from "./harness";

const MIGRATION = "20261227100000_reimbursement_links.sql";

const id = (last: string) => `00000000-0000-4000-8000-0000000000${last}`;

/** Made-up rows: each one's ID, amount in minor units, currency, type and rate to USD. */
const ROWS = {
  dinner: [id("c1"), -20000, "USD", "spending", "1"],
  hotel: [id("c2"), -10000, "USD", "spending", "1"],
  museum: [id("c3"), -5000, "EUR", "spending", "1.08"],
  friend: [id("d1"), 10000, "USD", null, "1"],
  secondFriend: [id("d2"), 15000, "USD", null, "1"],
  present: [id("e2"), -8000, "USD", "personal", "1"],
  refund: [id("e3"), 2500, "USD", "spending", "1"],
} as const;
type RowName = keyof typeof ROWS;

const idOf = (row: RowName) => ROWS[row][0];

/** Another user's payment, which the owner can't see. */
const NOT_MINE = id("f1");

type Part = { payment: string; amount: number; counted?: number };
type Link = { reimbursement_id: string; payment_id: string; amount_minor: number; counted_minor: number };

let db: PGlite;

beforeAll(async () => {
  db = await createTestDatabase();
  for (const [name, [rowId, amount, currency, type, rate]] of Object.entries(ROWS)) {
    await db.exec(
      insertTransaction(OWNER, name, {
        id: `'${rowId}'`,
        amount_minor: String(amount),
        base_amount_minor: String(Math.round(amount * Number(rate))),
        base_rate: `'${rate}'`,
        currency: `'${currency}'`,
        type: type === null ? "null" : `'${type}'`,
      }),
    );
  }
  await db.exec(insertTransaction(OTHER, "not-mine", { id: `'${NOT_MINE}'`, type: "'spending'" }));
}, 60_000);

afterAll(() => db.close());

function setReimbursement(tx: Transaction, row: RowName, parts: readonly Part[]) {
  const links = parts.map(({ payment, amount, counted = amount }) => ({
    payment_id: payment,
    amount_minor: amount,
    counted_minor: counted,
  }));
  return tx.query("select public.set_reimbursement($1, $2)", [idOf(row), JSON.stringify(links)]);
}

async function linksIn(tx: Transaction): Promise<Link[]> {
  const { rows } = await tx.query<Link>(
    `select reimbursement_id, payment_id, amount_minor::float8 as amount_minor,
       counted_minor::float8 as counted_minor
     from public.reimbursement_links order by reimbursement_id, payment_id`,
  );
  return rows;
}

async function typeOf(tx: Transaction, row: RowName): Promise<string | null> {
  const { rows } = await tx.query<{ type: string | null }>(
    "select type from public.transactions where id = $1",
    [idOf(row)],
  );
  return rows[0].type;
}

const asOwner = <T>(work: (tx: Transaction) => Promise<T>) => runAs(db, withMfa(OWNER), work);

describe("set_reimbursement", () => {
  it("links $100 back to a $200 payment", async () => {
    await asOwner(async (tx) => {
      await setReimbursement(tx, "friend", [{ payment: idOf("dinner"), amount: 10000 }]);

      expect(await typeOf(tx, "friend")).toBe("reimbursement");
      expect(await linksIn(tx)).toEqual([
        {
          reimbursement_id: idOf("friend"),
          payment_id: idOf("dinner"),
          amount_minor: 10000,
          counted_minor: 10000,
        },
      ]);
    });
  });

  it("links one reimbursement to several payments, in two currencies, and leaves a part over", async () => {
    await asOwner(async (tx) => {
      await setReimbursement(tx, "friend", [
        { payment: idOf("hotel"), amount: 4000 },
        { payment: idOf("museum"), amount: 5400, counted: 5000 },
      ]);

      const { rows } = await tx.query(
        "select currency, counted_currency from public.reimbursement_links order by payment_id",
      );
      expect(rows).toEqual([
        { currency: "USD", counted_currency: "USD" },
        { currency: "USD", counted_currency: "EUR" },
      ]);
    });
  });

  it("replaces the links it had, and an empty list leaves it waiting", async () => {
    await asOwner(async (tx) => {
      await setReimbursement(tx, "friend", [{ payment: idOf("dinner"), amount: 10000 }]);
      await setReimbursement(tx, "friend", [{ payment: idOf("hotel"), amount: 10000 }]);
      expect((await linksIn(tx)).map(({ payment_id }) => payment_id)).toEqual([idOf("hotel")]);

      await setReimbursement(tx, "friend", []);
      expect(await linksIn(tx)).toEqual([]);
      expect(await typeOf(tx, "friend")).toBe("reimbursement");
    });
  });

  it("clears the category and the suggestion the row had", async () => {
    await asOwner(async (tx) => {
      await tx.query(
        `update public.transactions
         set category_id = $1, category_source = 'manual', suggested_category_id = $1 where id = $2`,
        [OWNER.categoryId, idOf("refund")],
      );
      await setReimbursement(tx, "refund", []);

      const { rows } = await tx.query(
        "select category_id, category_source, suggested_category_id from public.transactions where id = $1",
        [idOf("refund")],
      );
      expect(rows).toEqual([{ category_id: null, category_source: null, suggested_category_id: null }]);
    });
  });

  it("lets two reimbursements fill one payment to the cent, and no further", async () => {
    await asOwner(async (tx) => {
      await setReimbursement(tx, "friend", [{ payment: idOf("dinner"), amount: 10000 }]);
      await setReimbursement(tx, "secondFriend", [{ payment: idOf("dinner"), amount: 10000 }]);
      expect(await linksIn(tx)).toHaveLength(2);

      await expect(
        setReimbursement(tx, "secondFriend", [{ payment: idOf("dinner"), amount: 10001 }]),
      ).rejects.toThrow(/more than a payment/);
    });
  });

  it.each<[string, RowName, readonly Part[], RegExp]>([
    ["money out", "dinner", [], /can't be a reimbursement/],
    ["a payment that's Personal", "friend", [{ payment: idOf("present"), amount: 100 }], /isn't a payment/],
    ["money in as the payment", "friend", [{ payment: idOf("refund"), amount: 100 }], /isn't a payment/],
    ["more than the reimbursement", "friend", [{ payment: idOf("dinner"), amount: 10001 }], /more than the reimbursement/],
    [
      "parts that together are more than the reimbursement",
      "friend",
      [{ payment: idOf("dinner"), amount: 6000 }, { payment: idOf("hotel"), amount: 4001 }],
      /more than the reimbursement/,
    ],
    ["more than the payment", "secondFriend", [{ payment: idOf("hotel"), amount: 10001 }], /more than a payment/],
    [
      "more than a payment in another currency",
      "secondFriend",
      [{ payment: idOf("museum"), amount: 5401, counted: 5001 }],
      /more than a payment/,
    ],
    // $40.00 is €37.04 at 1.08.
    ["swapped amounts", "friend", [{ payment: idOf("museum"), amount: 3704, counted: 4000 }], /worth the same/],
    ["a cent for all of €50.00", "friend", [{ payment: idOf("museum"), amount: 1, counted: 5000 }], /worth the same/],
    ["an amount off by two cents", "friend", [{ payment: idOf("museum"), amount: 4000, counted: 3702 }], /worth the same/],
    [
      "unequal parts in one currency",
      "friend",
      [{ payment: idOf("dinner"), amount: 100, counted: 99 }],
      /one_currency_counts_one_to_one/,
    ],
    ["a part of zero", "friend", [{ payment: idOf("dinner"), amount: 0 }], /check/],
    [
      "the same payment twice",
      "friend",
      [{ payment: idOf("dinner"), amount: 1 }, { payment: idOf("dinner"), amount: 2 }],
      /duplicate key/,
    ],
    ["another user's payment", "friend", [{ payment: NOT_MINE, amount: 100 }], /can't use a payment/],
    ["the row itself", "friend", [{ payment: idOf("friend"), amount: 100 }], /link_joins_two_rows/],
  ])("refuses %s, and changes nothing", async (_name, row, parts, reason) => {
    // Its own database, because a refusal ends the transaction it's in.
    const own = (await db.clone()) as PGlite;
    const all = async () => (await own.query("select * from public.transactions order by id")).rows;
    const before = await all();

    await expect(
      commitAs(own, withMfa(OWNER), (tx) => setReimbursement(tx, row, parts)),
    ).rejects.toThrow(reason);

    expect(await all()).toEqual(before);
    expect((await own.query("select * from public.reimbursement_links")).rows).toEqual([]);
    await own.close();
  });

  it.each([
    ["hidden", "hidden = true"],
    ["half of a transfer", `type = 'transfer', transfer_pair_id = '${id("99")}'`],
  ])("refuses a row that's %s", async (_name, change) => {
    await asOwner(async (tx) => {
      await tx.query(`update public.transactions set ${change} where id = $1`, [idOf("friend")]);

      await expect(setReimbursement(tx, "friend", [])).rejects.toThrow(/can't be a reimbursement/);
    });
  });

  it("refuses a hidden payment", async () => {
    await asOwner(async (tx) => {
      await tx.query("update public.transactions set hidden = true where id = $1", [idOf("dinner")]);

      await expect(
        setReimbursement(tx, "friend", [{ payment: idOf("dinner"), amount: 100 }]),
      ).rejects.toThrow(/isn't a payment/);
    });
  });

  const toDinner = (rest: object) => JSON.stringify([{ payment_id: idOf("dinner"), ...rest }]);
  it.each([
    ["no list at all", null, /can't use a payment/],
    ["something that isn't a list", JSON.stringify({ payment_id: idOf("dinner") }), /array/],
    ["a part with no payment", JSON.stringify([{ amount_minor: 1, counted_minor: 1 }]), /can't use a payment/],
    ["a part with no amount", toDinner({ counted_minor: 1 }), /null value/],
    ["a negative part", toDinner({ amount_minor: -1, counted_minor: -1 }), /check/],
    ["a part that isn't whole cents", toDinner({ amount_minor: 1.5, counted_minor: 1.5 }), /invalid input syntax/],
  ])("refuses %s, so a mistake can't clear the links", async (_name, list, reason) => {
    await asOwner(async (tx) => {
      await expect(
        tx.query("select public.set_reimbursement($1, $2)", [idOf("friend"), list]),
      ).rejects.toThrow(reason);
    });
  });

  it("takes two amounts that differ by the rounding alone", async () => {
    await asOwner(async (tx) => {
      // $10.00 is €9.259 at 1.08, and the app rounds it once.
      await setReimbursement(tx, "friend", [{ payment: idOf("museum"), amount: 1000, counted: 926 }]);

      expect(await linksIn(tx)).toMatchObject([{ amount_minor: 1000, counted_minor: 926 }]);
    });
  });

  it.each([
    ["logged out", LOGGED_OUT, /permission denied/],
    ["with a password only", passwordOnly(OWNER), /can't use that row/],
    ["as another user", withMfa(OTHER), /can't use that row/],
  ] as const)("can't be used %s", async (_name, session, reason) => {
    await expect(runAs(db, session, (tx) => setReimbursement(tx, "friend", []))).rejects.toThrow(reason);
  });

  it("runs as the caller, with an empty search path", async () => {
    const { rows } = await db.query(
      `select prosecdef, proconfig from pg_proc where proname = 'set_reimbursement'`,
    );
    expect(rows).toEqual([{ prosecdef: false, proconfig: ['search_path=""'] }]);
  });
});

describe("a link", () => {
  const link = (reimbursement: string, payment: string, currency = "USD") =>
    `insert into public.reimbursement_links
       (reimbursement_id, payment_id, amount_minor, currency, counted_minor, counted_currency)
     values ('${reimbursement}', '${payment}', 100, '${currency}', 100, 'USD')`;

  it.each([
    ["another user's payment", link(idOf("friend"), NOT_MINE), /links_payment_fkey/],
    ["another user's money in", link(NOT_MINE, idOf("dinner")), /links_reimbursement_fkey/],
    ["a currency the row isn't in", link(idOf("friend"), idOf("dinner"), "EUR"), /links_reimbursement_fkey/],
  ])("can't name %s, even written directly", async (_name, sql, reason) => {
    // Checked at the end of the statement, so it has to be the last one.
    await expect(asOwner((tx) => tx.query(sql))).rejects.toThrow(reason);
  });

  it.each([
    ["the payment's type changes", "type = 'personal'", "dinner"],
    ["the payment is hidden", "hidden = true", "dinner"],
    ["the reimbursement's type changes", "type = 'income'", "friend"],
    ["the reimbursement is hidden", "hidden = true", "friend"],
  ] as const)("stays as it was when %s", async (_name, change, row) => {
    await asOwner(async (tx) => {
      await setReimbursement(tx, "friend", [{ payment: idOf("dinner"), amount: 10000 }]);
      const before = await linksIn(tx);

      await tx.query(`update public.transactions set ${change} where id = $1`, [idOf(row)]);

      expect(await linksIn(tx)).toEqual(before);
    });
  });

  it("still holds its part while its reimbursement is hidden", async () => {
    await asOwner(async (tx) => {
      await setReimbursement(tx, "friend", [{ payment: idOf("hotel"), amount: 10000 }]);
      await tx.query("update public.transactions set hidden = true where id = $1", [idOf("friend")]);

      await expect(
        setReimbursement(tx, "secondFriend", [{ payment: idOf("hotel"), amount: 1 }]),
      ).rejects.toThrow(/more than a payment/);
    });
  });

  it("holds nothing once its row is no reimbursement, and that row can't take the part back", async () => {
    await asOwner(async (tx) => {
      const hotel = [{ payment: idOf("hotel"), amount: 10000 }];
      await setReimbursement(tx, "friend", hotel);
      await tx.query("update public.transactions set type = 'income' where id = $1", [idOf("friend")]);
      await setReimbursement(tx, "secondFriend", hotel);

      await expect(setReimbursement(tx, "friend", hotel)).rejects.toThrow(/more than a payment/);
    });
  });

  it("can't be brought back by an edit of its row's type, past what's left of the payment", async () => {
    await asOwner(async (tx) => {
      const hotel = [{ payment: idOf("hotel"), amount: 10000 }];
      await setReimbursement(tx, "friend", hotel);
      await tx.query("update public.transactions set type = 'income' where id = $1", [idOf("friend")]);
      await setReimbursement(tx, "secondFriend", hotel);

      await expect(
        tx.query("update public.transactions set type = 'reimbursement' where id = $1", [idOf("friend")]),
      ).rejects.toThrow(/has old links/);
    });
  });

  it("is replaced when its row is made a reimbursement again", async () => {
    await asOwner(async (tx) => {
      await setReimbursement(tx, "friend", [{ payment: idOf("hotel"), amount: 10000 }]);
      await tx.query("update public.transactions set type = 'income' where id = $1", [idOf("friend")]);
      await setReimbursement(tx, "friend", [{ payment: idOf("dinner"), amount: 500 }]);

      expect(await linksIn(tx)).toMatchObject([{ payment_id: idOf("dinner"), amount_minor: 500 }]);
    });
  });

  it("can't be changed in place, only replaced", async () => {
    await expect(
      asOwner((tx) => tx.query("update public.reimbursement_links set amount_minor = 1")),
    ).rejects.toThrow(/permission denied/);
  });

  it.each(["dinner", "friend"] as const)("goes with its %s, and the other row stays", async (deleted) => {
    await asOwner(async (tx) => {
      await setReimbursement(tx, "friend", [{ payment: idOf("dinner"), amount: 10000 }]);
      await tx.query("delete from public.transactions where id = $1", [idOf(deleted)]);

      expect(await linksIn(tx)).toEqual([]);
      expect(await typeOf(tx, deleted === "dinner" ? "friend" : "dinner")).not.toBeNull();
    });
  });
});

describe("the reimbursement type", () => {
  it("is refused on money out", async () => {
    await expect(
      asOwner((tx) =>
        tx.query("update public.transactions set type = 'reimbursement' where id = $1", [idOf("dinner")]),
      ),
    ).rejects.toThrow(/reimbursement_is_money_in/);
  });

  it("can't be given by a rule", async () => {
    await expect(
      asOwner((tx) =>
        tx.query(
          "insert into public.rules (match_on, value, type) values ('ppdId', '456', 'reimbursement')",
        ),
      ),
    ).rejects.toThrow(/rules_type_check/);
  });
});

describe("the migration", () => {
  it("replaces the one check on a row's type, and changes no stored row", async () => {
    const older = await createDatabaseBefore(MIGRATION);
    await older.exec(`
      insert into auth.users (id) values ('${OWNER.id}');
      insert into public.accounts (id, user_id, name, last_four, format, currency, country)
        values ('${OWNER.accountId}', '${OWNER.id}', 'Checking', '1111', 'chase-bank', 'USD', 'US');
      ${insertTransaction(OWNER, "stored", { type: "'income'", amount_minor: "500" })};
      ${insertTransaction(OWNER, "in-review")};
    `);
    const stored = async () => (await older.query("select * from public.transactions order by id")).rows;
    const before = await stored();

    await applyMigration(older, MIGRATION);

    expect(before).toHaveLength(2);
    expect(await stored()).toEqual(before);
    const { rows } = await older.query<{ conname: string }>(
      `select conname from pg_constraint
       where conrelid = 'public.transactions'::regclass and contype = 'c'
         and pg_get_constraintdef(oid) like '%transfer%'`,
    );
    expect(rows).toEqual([{ conname: "transactions_type_check" }]);
    await older.close();
  });


  /** Every table, rule, trigger, function and right the app's schema has, as text. */
  async function schemaOf(database: PGlite): Promise<unknown[]> {
    const { rows } = await database.query(`
      select conrelid::regclass::text as on_table, conname as name, pg_get_constraintdef(oid) as what
        from pg_constraint where connamespace = 'public'::regnamespace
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

  it("can be undone with its own lines, which bring back the old schema and send reimbursements to review", async () => {
    const own = (await db.clone()) as PGlite;
    await commitAs(own, withMfa(OWNER), (tx) =>
      setReimbursement(tx, "friend", [{ payment: idOf("dinner"), amount: 10000 }]),
    );
    const file = readFileSync(new URL(`../migrations/${MIGRATION}`, import.meta.url), "utf8");
    const undo = [...file.matchAll(/^-- undo: (.*)$/gm)].map(([, line]) => line).join("\n");

    await own.exec(undo);

    const older = await createDatabaseBefore(MIGRATION);
    expect(await schemaOf(own)).toEqual(await schemaOf(older));
    const { rows } = await own.query("select type from public.transactions where id = $1", [idOf("friend")]);
    expect(rows).toEqual([{ type: null }]);
    await Promise.all([own.close(), older.close()]);
  });
});
