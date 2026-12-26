import type { PGlite, Transaction } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  applyMigration,
  commitAs,
  createDatabaseBefore,
  createTestDatabase,
  insertLinkedRows,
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
  SECRET_KEY,
  splitIdOf,
  tripIds,
  undoLinesIn,
  withMfa,
  type Session,
} from "./harness";

const MIGRATION = "20261227110000_transaction_parts.sql";

const id = (last: string) => `00000000-0000-4000-8000-0000000000${last}`;
const GROCERIES = OWNER.categoryId;
const EDUCATION = id("c9");

/** Made-up rows: each one's ID, amount in minor units, currency and type. */
const ROWS = {
  bill: [id("c1"), -3796, "USD", "spending"],
  inReview: [id("c2"), -3796, "USD", null],
  german: [id("c3"), -3000, "EUR", "spending"],
  present: [id("c4"), -3796, "USD", "personal"],
  refund: [id("c5"), 2000, "USD", "spending"],
  salary: [id("c6"), 3796, "USD", "income"],
  toSavings: [id("c7"), -3796, "USD", "saved"],
} as const;
type RowName = keyof typeof ROWS;

const idOf = (row: RowName) => ROWS[row][0];

/** Another user's row, which the owner can't see. */
const NOT_MINE = id("f1");

type Part = {
  amount: number;
  type?: string;
  category?: string | null;
  note?: string | null;
  /** Left out, the part gets the row's own trip. */
  trip?: { trip_id: string | null; trip_category_id?: string | null };
};
type StoredPart = {
  position: number;
  amount_minor: number;
  currency: string;
  type: string;
  category_id: string | null;
  note: string | null;
};

const BOOK: Part = { amount: -3000, category: EDUCATION, note: "Book" };
const SOAP: Part = { amount: -796, category: GROCERIES, note: "Dish soap" };

let db: PGlite;

beforeAll(async () => {
  db = await createTestDatabase();
  await db.exec(
    `insert into public.categories (id, user_id, name) values ('${EDUCATION}', '${OWNER.id}', 'Education')`,
  );
  for (const [name, [rowId, amount, currency, type]] of Object.entries(ROWS)) {
    await db.exec(
      insertTransaction(OWNER, name, {
        id: `'${rowId}'`,
        amount_minor: String(amount),
        currency: `'${currency}'`,
        type: type === null ? "null" : `'${type}'`,
        ...(type === "spending" && {
          category_id: `'${GROCERIES}'`,
          category_source: "'manual'",
          suggested_category_id: `'${GROCERIES}'`,
        }),
      }),
    );
  }
  await db.exec(insertLinkedRows(OWNER));
  await db.exec(insertTrip(OWNER));
  await db.exec(insertTrip(OTHER));
  await db.exec(insertTransaction(OTHER, "not-mine", { id: `'${NOT_MINE}'`, type: "'spending'" }));
}, 60_000);

afterAll(() => db.close());

function listOf(parts: readonly Part[]): string {
  return JSON.stringify(
    parts.map(({ amount, type = "spending", category = null, note = null, trip = {} }) => ({
      amount_minor: amount,
      type,
      category_id: category,
      note,
      ...trip,
    })),
  );
}

const setSplit = (tx: Transaction, rowId: string, parts: readonly Part[]) =>
  tx.query("select public.set_split($1, $2)", [rowId, listOf(parts)]);

/** The check runs as a save ends, so a test that rolls back has to ask for it. */
const endSave = (tx: Transaction) => tx.exec("set constraints all immediate");

const asOwner = <T>(work: (tx: Transaction) => Promise<T>) =>
  runAs(db, withMfa(OWNER), async (tx) => {
    const result = await work(tx);
    await endSave(tx);
    return result;
  });

async function partsOf(tx: Transaction, rowId: string): Promise<StoredPart[]> {
  const { rows } = await tx.query<StoredPart>(
    `select position, amount_minor::float8 as amount_minor, currency, type, category_id, note
     from public.transaction_parts where transaction_id = $1 order by position`,
    [rowId],
  );
  return rows;
}

async function rowOf(tx: Transaction, rowId: string) {
  const { rows } = await tx.query(
    `select type, category_id, category_source, suggested_category_id
     from public.transactions where id = $1`,
    [rowId],
  );
  return rows[0];
}

const NOT_SORTED = { category_id: null, category_source: null, suggested_category_id: null };

/** Runs work as a save of its own that has to fail, and finds every row as it was. */
async function refusesAndChangesNothing(
  work: (tx: Transaction) => Promise<unknown>,
  reason: RegExp,
): Promise<void> {
  // Its own database, because a refusal ends the transaction it's in.
  const own = (await db.clone()) as PGlite;
  const stored = async () => [
    (await own.query("select * from public.transactions order by id")).rows,
    (await own.query("select * from public.transaction_parts order by id")).rows,
  ];
  const before = await stored();

  await expect(commitAs(own, withMfa(OWNER), work)).rejects.toThrow(reason);

  expect(await stored()).toEqual(before);
  await own.close();
}

describe("set_split", () => {
  it("stores the parts in order, and leaves the row's category to them", async () => {
    await asOwner(async (tx) => {
      await setSplit(tx, idOf("bill"), [BOOK, SOAP]);

      expect(await rowOf(tx, idOf("bill"))).toEqual({ type: "split", ...NOT_SORTED });
      expect(await partsOf(tx, idOf("bill"))).toEqual([
        { position: 0, amount_minor: -3000, currency: "USD", type: "spending", category_id: EDUCATION, note: "Book" },
        { position: 1, amount_minor: -796, currency: "USD", type: "spending", category_id: GROCERIES, note: "Dish soap" },
      ]);
    });
  });

  it.each<[string, RowName, readonly Part[]]>([
    ["a row still in review", "inReview", [BOOK, SOAP]],
    ["a personal row", "present", [BOOK, SOAP]],
    ["part of it personal, with no name", "bill", [BOOK, { amount: -796, type: "personal" }]],
    ["a refund", "refund", [{ ...BOOK, amount: 1999 }, { ...SOAP, amount: 1 }]],
    ["a euro row, in euros", "german", [{ ...BOOK, amount: -1000 }, { ...SOAP, amount: -2000 }]],
  ])("takes %s", async (_name, row, parts) => {
    await asOwner(async (tx) => {
      await setSplit(tx, idOf(row), parts);
      await endSave(tx);

      const stored = await partsOf(tx, idOf(row));
      expect(stored.map(({ amount_minor }) => amount_minor)).toEqual(parts.map(({ amount }) => amount));
      expect(new Set(stored.map(({ currency }) => currency))).toEqual(new Set([ROWS[row][2]]));
    });
  });

  it("replaces the parts it had", async () => {
    await asOwner(async (tx) => {
      await setSplit(tx, idOf("bill"), [BOOK, SOAP]);
      await setSplit(tx, idOf("bill"), [{ ...SOAP, amount: -3700 }, { ...BOOK, amount: -96 }]);

      expect((await partsOf(tx, idOf("bill"))).map(({ note }) => note)).toEqual(["Dish soap", "Book"]);
    });
  });

  it("takes the split away with an empty list, and leaves the row in review", async () => {
    await asOwner(async (tx) => {
      await setSplit(tx, idOf("bill"), [BOOK, SOAP]);
      await setSplit(tx, idOf("bill"), []);

      expect(await partsOf(tx, idOf("bill"))).toEqual([]);
      expect(await rowOf(tx, idOf("bill"))).toEqual({ type: "spending", ...NOT_SORTED });
    });
  });

  it.each<[string, string, readonly Part[], RegExp]>([
    ["parts a cent short", idOf("bill"), [BOOK, { ...SOAP, amount: -795 }], /don't add up/],
    ["parts a cent over", idOf("bill"), [BOOK, { ...SOAP, amount: -797 }], /don't add up/],
    ["one part", idOf("bill"), [{ ...BOOK, amount: -3796 }], /don't add up/],
    ["a part with the other sign", idOf("bill"), [{ ...BOOK, amount: -3896 }, { ...SOAP, amount: 100 }], /don't add up/],
    ["a part of zero", idOf("bill"), [{ ...BOOK, amount: -3796 }, { ...SOAP, amount: 0 }], /check/],
    ["spending with no category", idOf("bill"), [BOOK, { amount: -796 }], /spending_parts_have_a_category/],
    ["a personal part with a category", idOf("bill"), [BOOK, { ...SOAP, type: "personal" }], /spending_parts_have_a_category/],
    ["a part that's income", idOf("bill"), [BOOK, { amount: -796, type: "income" }], /check/],
    ["an empty name", idOf("bill"), [BOOK, { ...SOAP, note: " " }], /filled_text/],
    ["another user's category", idOf("bill"), [BOOK, { ...SOAP, category: OTHER.categoryId }], /parts_category_fkey/],
    ["another user's row", NOT_MINE, [BOOK, SOAP], /can't use that row/],
    ["income", idOf("salary"), [{ ...BOOK, amount: 3000 }, { ...SOAP, amount: 796 }], /can't be split/],
    ["money saved", idOf("toSavings"), [BOOK, SOAP], /can't be split/],
    ["a reimbursement", linkedIds(OWNER).reimbursement, [], /can't be split/],
    ["a payment that was paid back", linkedIds(OWNER).payment, [{ ...BOOK, amount: -1000 }, { ...SOAP, amount: -250 }], /reimbursement linked/],
    ["taking a split off a row that has none", idOf("bill"), [], /isn't split/],
  ])("refuses %s, and changes nothing", async (_name, rowId, parts, reason) => {
    await refusesAndChangesNothing((tx) => setSplit(tx, rowId, parts), reason);
  });

  it.each([
    ["no list at all", null, /don't add up/],
    ["something that isn't a list", "{}", /array/],
    ["a part with no amount", JSON.stringify([{ type: "personal" }]), /null value/],
    ["a part that isn't whole cents", JSON.stringify([{ type: "personal", amount_minor: 1.5 }]), /invalid input syntax/],
  ])("refuses %s, and changes nothing", async (_name, list, reason) => {
    await refusesAndChangesNothing(
      (tx) => tx.query("select public.set_split($1, $2)", [idOf("bill"), list]),
      reason,
    );
  });

  it.each([
    ["hidden", "hidden = true"],
    ["half of a transfer", `type = null, category_id = null, transfer_pair_id = '${id("99")}'`],
  ])("refuses a row that's %s", async (_name, change) => {
    await expect(
      asOwner(async (tx) => {
        await tx.query(`update public.transactions set ${change} where id = $1`, [idOf("bill")]);
        await setSplit(tx, idOf("bill"), [BOOK, SOAP]);
      }),
    ).rejects.toThrow(/can't be split/);
  });

  it.each<[string, Session, RegExp]>([
    ["logged out", LOGGED_OUT, /permission denied/],
    ["with a password only", passwordOnly(OWNER), /can't use that row/],
    ["as another user", withMfa(OTHER), /can't use that row/],
  ])("can't be used %s", async (_name, session, reason) => {
    await expect(runAs(db, session, (tx) => setSplit(tx, idOf("bill"), [BOOK, SOAP]))).rejects.toThrow(reason);
  });

  it("runs as the caller, with an empty search path, and so does the check", async () => {
    const { rows } = await db.query(
      `select prosecdef, proconfig from pg_proc where proname in ('set_split', 'check_split_adds_up')`,
    );
    expect(rows).toEqual(Array(2).fill({ prosecdef: false, proconfig: ['search_path=""'] }));
  });
});

describe("a split row, whoever writes to it", () => {
  const split = (tx: Transaction) => setSplit(tx, idOf("bill"), [BOOK, SOAP]);
  const insertPart = `insert into public.transaction_parts (transaction_id, position, amount_minor, currency, type)`;

  it.each([
    ["a plain edit of its type", "update public.transactions set type = 'income' where type = 'split'", /Only a split row/],
    ["taking one part away", "delete from public.transaction_parts where position = 1", /don't add up/],
    ["taking all parts away", "delete from public.transaction_parts", /don't add up/],
    ["one part more", `${insertPart} values ('${idOf("bill")}', 2, -1, 'USD', 'personal')`, /don't add up/],
    ["another name for a part", "update public.transaction_parts set note = 'Changed'", /permission denied/],
    ["a part on another row", `${insertPart} values ('${idOf("inReview")}', 0, -1, 'USD', 'personal')`, /Only a split row/],
    ["a part in another currency", `${insertPart} values ('${idOf("bill")}', 2, -1, 'EUR', 'personal')`, /parts_transaction_fkey/],
    ["a part on another user's row", `${insertPart} values ('${NOT_MINE}', 0, -1, 'USD', 'personal')`, /parts_transaction_fkey/],
    ["the type on a row with no parts", `update public.transactions set type = 'split', category_id = null where id = '${idOf("bill")}' `, /don't add up/],
    ["a category that a part uses, deleted", `delete from public.categories where id = '${EDUCATION}'`, /parts_category_fkey/],
  ])("refuses %s", async (name, sql, reason) => {
    await expect(
      asOwner(async (tx) => {
        if (!name.includes("no parts")) {
          await split(tx);
          // Checks the split now, so only the write below can be what's refused.
          await endSave(tx);
        }
        await tx.query(sql);
      }),
    ).rejects.toThrow(reason);
  });

  it("can be hidden and shown again with its parts", async () => {
    await asOwner(async (tx) => {
      await split(tx);
      await tx.query("update public.transactions set hidden = true where id = $1", [idOf("bill")]);
      expect(await partsOf(tx, idOf("bill"))).toHaveLength(2);
    });
  });

  it("can't be the payment of a reimbursement", async () => {
    await expect(
      asOwner(async (tx) => {
        await split(tx);
        await tx.query("select public.set_reimbursement($1, $2)", [
          linkedIds(OWNER).reimbursement,
          JSON.stringify([{ payment_id: idOf("bill"), amount_minor: 100, counted_minor: 100 }]),
        ]);
      }),
    ).rejects.toThrow(/isn't a payment/);
  });

  it("goes with its parts when it's deleted", async () => {
    await asOwner(async (tx) => {
      await split(tx);
      await tx.query("delete from public.transactions where id = $1", [idOf("bill")]);
      await endSave(tx);
      expect(await partsOf(tx, idOf("bill"))).toEqual([]);
    });
  });

  it("can't be given by a rule", async () => {
    await expect(
      asOwner((tx) => tx.query("insert into public.rules (match_on, value, type) values ('ppdId', '456', 'split')")),
    ).rejects.toThrow(/rules_type_check/);
  });
});

describe("a split row that something else reaches", () => {
  it("keeps its parts when its file is imported again", async () => {
    await asOwner(async (tx) => {
      await setSplit(tx, idOf("bill"), [BOOK, SOAP]);
      const again = {
        account_id: OWNER.accountId,
        fingerprint: "bill",
        posted_on: "2026-10-01",
        amount_minor: -3796,
        currency: "USD",
        description: "SYNTHETIC SHOP",
        base_amount_minor: -3796,
        base_currency: "USD",
        base_rate: "1",
        possible_duplicate: false,
        type: "income",
      };
      const { rows } = await tx.query("select public.import_transactions($1::jsonb, '[]', '[]') as counts", [
        JSON.stringify([again]),
      ]);

      expect(rows).toEqual([{ counts: { new: 0, skipped: 1, possible_duplicates: 0 } }]);
      expect(await rowOf(tx, idOf("bill"))).toEqual({ type: "split", ...NOT_SORTED });
      expect((await partsOf(tx, idOf("bill"))).map(({ note }) => note)).toEqual(["Book", "Dish soap"]);
    });
  });

  it("can't become a reimbursement while it has parts", async () => {
    await expect(
      asOwner(async (tx) => {
        await setSplit(tx, idOf("refund"), [{ ...BOOK, amount: 1500 }, { ...SOAP, amount: 500 }]);
        await tx.query("select public.set_reimbursement($1, '[]')", [idOf("refund")]);
      }),
    ).rejects.toThrow(/Only a split row/);
  });

  it("can be made from a payment whose old link holds nothing", async () => {
    await asOwner(async (tx) => {
      const { payment, reimbursement } = linkedIds(OWNER);
      await tx.query("update public.transactions set type = 'income' where id = $1", [reimbursement]);
      await setSplit(tx, payment, [{ ...BOOK, amount: -1000 }, { ...SOAP, amount: -250 }]);
      expect(await partsOf(tx, payment)).toHaveLength(2);
    });
  });
});

describe("a part's trip", () => {
  const { trip: TRIP, category: LODGING, row: HOTEL } = tripIds(OWNER);
  const halves: Part[] = [{ ...BOOK, amount: -1000 }, { ...SOAP, amount: -250 }];

  async function tripsOf(tx: Transaction, rowId: string) {
    const { rows } = await tx.query(
      "select trip_id, trip_category_id from public.transaction_parts where transaction_id = $1 order by position",
      [rowId],
    );
    return rows;
  }

  async function tripOfRow(tx: Transaction) {
    const { rows } = await tx.query("select trip_id, trip_category_id from public.transactions where id = $1", [HOTEL]);
    return rows[0];
  }

  it("is the row's own when the split doesn't mention one, and the row leaves the trip", async () => {
    await asOwner(async (tx) => {
      await setSplit(tx, HOTEL, halves);

      expect(await tripsOf(tx, HOTEL)).toEqual(Array(2).fill({ trip_id: TRIP, trip_category_id: LODGING }));
      expect(await tripOfRow(tx)).toEqual({ trip_id: null, trip_category_id: null });
    });
  });

  it("stays through an edit that doesn't mention it", async () => {
    await asOwner(async (tx) => {
      await setSplit(tx, HOTEL, halves);
      await setSplit(tx, HOTEL, [{ ...BOOK, amount: -1200 }, { ...SOAP, amount: -50 }]);

      expect(await tripsOf(tx, HOTEL)).toEqual(Array(2).fill({ trip_id: TRIP, trip_category_id: LODGING }));
    });
  });

  describe("when the parts differ", () => {
    const inLodging = { trip_id: TRIP, trip_category_id: LODGING };

    it.each<[string, Part["trip"]]>([
      ["one part is in no trip", { trip_id: null }],
      ["one part has no trip category", { trip_id: TRIP }],
    ])("isn't dropped by an edit that doesn't mention it: %s", async (_name, second) => {
      const parts = [{ ...halves[0], trip: inLodging }, { ...halves[1], trip: second }];

      await refusesAndChangesNothing(async (tx) => {
        await setSplit(tx, HOTEL, parts);
        await setSplit(tx, HOTEL, halves);
      }, /each one has to name its trip/);
      await refusesAndChangesNothing(async (tx) => {
        await setSplit(tx, HOTEL, parts);
        await setSplit(tx, HOTEL, [parts[0], halves[1]]);
      }, /each one has to name its trip/);
    });

    it("stays through an edit that names each one", async () => {
      await asOwner(async (tx) => {
        await setSplit(tx, HOTEL, [
          { ...halves[0], trip: inLodging },
          { ...halves[1], trip: { trip_id: null } },
        ]);
        await setSplit(tx, HOTEL, [
          { ...BOOK, amount: -1200, trip: inLodging },
          { ...SOAP, amount: -50, trip: { trip_id: null } },
        ]);

        expect(await tripsOf(tx, HOTEL)).toEqual([inLodging, { trip_id: null, trip_category_id: null }]);
      });
    });
  });

  it.each<[string, Part["trip"], object]>([
    ["with its category, when both parts share them", { trip_id: TRIP, trip_category_id: LODGING }, { trip_id: TRIP, trip_category_id: LODGING }],
    ["alone, when the parts share only the trip", { trip_id: TRIP }, { trip_id: TRIP, trip_category_id: null }],
    ["not at all, when a part is in none", { trip_id: null }, { trip_id: null, trip_category_id: null }],
  ])("goes back to the row when the split is taken away: %s", async (_name, second, trip) => {
    await asOwner(async (tx) => {
      await setSplit(tx, HOTEL, [halves[0], { ...halves[1], trip: second }]);
      await setSplit(tx, HOTEL, []);

      expect(await tripOfRow(tx)).toEqual(trip);
      expect(await rowOf(tx, HOTEL)).toEqual({ type: "spending", ...NOT_SORTED });
    });
  });

  it("can't be left out when its category is named", async () => {
    await refusesAndChangesNothing(
      (tx) =>
        tx.query("select public.set_split($1, $2)", [
          HOTEL,
          JSON.stringify([
            { amount_minor: -1000, type: "personal", trip_category_id: LODGING },
            { amount_minor: -250, type: "personal" },
          ]),
        ]),
      /part_trip_category_needs_a_trip/,
    );
  });

  it("can be another one, or none", async () => {
    await asOwner(async (tx) => {
      await setSplit(tx, HOTEL, [
        { ...halves[0], trip: { trip_id: TRIP } },
        { ...halves[1], trip: { trip_id: null } },
      ]);

      expect(await tripsOf(tx, HOTEL)).toEqual([
        { trip_id: TRIP, trip_category_id: null },
        { trip_id: null, trip_category_id: null },
      ]);
    });
  });

  it("can be changed in place, and takes its trip category with it when it's cleared", async () => {
    await asOwner(async (tx) => {
      await setSplit(tx, HOTEL, halves);
      await tx.exec("update public.transaction_parts set trip_id = null where position = 0");

      expect(await tripsOf(tx, HOTEL)).toEqual([
        { trip_id: null, trip_category_id: null },
        { trip_id: TRIP, trip_category_id: LODGING },
      ]);
    });
  });

  it("goes when the trip is deleted, and the part stays", async () => {
    await asOwner(async (tx) => {
      await setSplit(tx, HOTEL, halves);
      await tx.query("delete from public.trips where id = $1", [TRIP]);
      await endSave(tx);

      expect(await tripsOf(tx, HOTEL)).toEqual(Array(2).fill({ trip_id: null, trip_category_id: null }));
      expect(await rowOf(tx, HOTEL)).toMatchObject({ type: "split" });
    });
  });

  it("can't be another user's", async () => {
    await refusesAndChangesNothing(
      (tx) => setSplit(tx, HOTEL, [{ ...halves[0], trip: { trip_id: tripIds(OTHER).trip } }, halves[1]]),
      /parts_trip_fkey/,
    );
  });

  it("can't be put on the split row itself", async () => {
    await refusesAndChangesNothing(async (tx) => {
      await setSplit(tx, HOTEL, halves);
      await tx.query("update public.transactions set trip_id = $1 where id = $2", [TRIP, HOTEL]);
    }, /split_row_has_no_trip/);
  });
});

describe("the check", () => {
  it("refuses a changed amount on a split row, even by the database's owner", async () => {
    const own = (await db.clone()) as PGlite;
    await commitAs(own, withMfa(OWNER), (tx) => setSplit(tx, idOf("bill"), [BOOK, SOAP]));

    await expect(
      own.exec(`update public.transactions set amount_minor = -3797 where id = '${idOf("bill")}'`),
    ).rejects.toThrow(/don't add up/);
    await own.exec(`update public.transactions set amount_minor = -3797 where id = '${idOf("inReview")}'`);
    await own.close();
  });

  it("leaves out the secret key alone, which a restore uses", async () => {
    const own = (await db.clone()) as PGlite;
    await own.exec("grant select, insert, update on public.transactions to service_role");
    const halfDone = `update public.transactions set type = 'split', category_id = null where id = '${idOf("bill")}'`;

    await expect(own.exec(halfDone)).rejects.toThrow(/don't add up/);
    await expect(commitAs(own, withMfa(OWNER), (tx) => tx.query(halfDone))).rejects.toThrow(/don't add up/);
    await commitAs(own, SECRET_KEY, (tx) => tx.query(halfDone));

    await own.close();
  });

  it("doesn't run for a row that isn't split", async () => {
    const { rows } = await db.query<{ what: string }>(
      `select pg_get_triggerdef(oid) as what from pg_trigger
       where tgrelid = 'public.transactions'::regclass and tgname like '%split_adds_up' order by tgname`,
    );
    expect(rows.map(({ what }) => what.replace(/^.* FOR EACH ROW WHEN | EXECUTE.*$/g, ""))).toEqual([
      "(((old.type = 'split'::text) OR (new.type = 'split'::text)))",
      "((new.type = 'split'::text))",
    ]);
  });
});

// Each builds a database from the migrations, which takes seconds on a busy machine.
describe("the migration", { timeout: 30_000 }, () => {
  it("changes no stored row, linked ones included", async () => {
    const own = await createDatabaseBefore(MIGRATION);
    await own.exec(insertUser(OWNER));
    await own.exec(insertLinkedRows(OWNER));
    const stored = async () => (await own.query("select * from public.transactions order by id")).rows;
    const before = await stored();

    await applyMigration(own, MIGRATION);

    expect(before).toHaveLength(3);
    expect(await stored()).toEqual(before);
    await own.close();
  });

  it("can be undone with its own lines, which bring back the old schema and send split rows to review", async () => {
    const own = await createDatabaseBefore(MIGRATION);
    const before = await schemaOf(own);
    await own.exec(insertUser(OWNER));
    await applyMigration(own, MIGRATION);
    await own.exec(insertSplitRow(OWNER));

    await own.exec(undoLinesIn(MIGRATION));

    expect(await schemaOf(own)).toEqual(before);
    const { rows } = await own.query("select type, category_id from public.transactions where id = $1", [
      splitIdOf(OWNER),
    ]);
    expect(rows).toEqual([{ type: "spending", category_id: null }]);
    await own.close();
  });
});
