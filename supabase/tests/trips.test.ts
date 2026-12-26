import type { PGlite, Transaction } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  applyMigration,
  createDatabaseBefore,
  createTestDatabase,
  insertLinkedRows,
  insertTransaction,
  insertTrip,
  insertUser,
  OTHER,
  OWNER,
  runAs,
  schemaOf,
  tripIds,
  undoLinesIn,
  withMfa,
} from "./harness";

const MIGRATION = "20261227105000_trips.sql";

const id = (last: string) => `00000000-0000-4000-8000-0000000000${last}`;
const { trip: TRIP, category: LODGING, row: HOTEL } = tripIds(OWNER);
const [OTHER_TRIP, OTHER_TRIP_FOOD, TRAIN] = [id("c1"), id("c2"), id("c3")];

let db: PGlite;

beforeAll(async () => {
  db = await createTestDatabase();
  await db.exec(insertTrip(OWNER));
  await db.exec(insertTrip(OTHER));
  // A second trip, and a row in the first trip with no trip category.
  await db.exec(`
    insert into public.trips (id, user_id, name) values ('${OTHER_TRIP}', '${OWNER.id}', 'Second Trip');
    insert into public.trip_categories (id, user_id, trip_id, name)
      values ('${OTHER_TRIP_FOOD}', '${OWNER.id}', '${OTHER_TRIP}', 'Food');
    ${insertTransaction(OWNER, "train", { id: `'${TRAIN}'`, type: "'spending'", trip_id: `'${TRIP}'` })};
  `);
}, 60_000);

afterAll(() => db.close());

const asOwner = <T>(work: (tx: Transaction) => Promise<T>) => runAs(db, withMfa(OWNER), work);

/** A row's trip, and what a trip must never change. */
async function rowOf(tx: Transaction, rowId: string) {
  const { rows } = await tx.query(
    `select trip_id, trip_category_id, type, category_id, amount_minor::float8 as amount_minor, base_amount_minor::float8 as base
     from public.transactions where id = $1`,
    [rowId],
  );
  return rows[0];
}

const UNCHANGED = { type: "spending", category_id: null, amount_minor: -1250, base: -1250 };
const setRow = (change: string) => `update public.transactions set ${change} where id = '${HOTEL}'`;

describe("a row's trip", () => {
  it("can be another one, with a category of that trip or none", async () => {
    await asOwner(async (tx) => {
      await tx.exec(setRow(`trip_id = '${OTHER_TRIP}', trip_category_id = '${OTHER_TRIP_FOOD}'`));
      expect(await rowOf(tx, HOTEL)).toEqual({ trip_id: OTHER_TRIP, trip_category_id: OTHER_TRIP_FOOD, ...UNCHANGED });

      await tx.exec(setRow("trip_category_id = null"));
      expect(await rowOf(tx, HOTEL)).toMatchObject({ trip_id: OTHER_TRIP, trip_category_id: null });
    });
  });

  it("takes its trip category with it when it's cleared", async () => {
    await asOwner(async (tx) => {
      await tx.exec(setRow("trip_id = null"));
      expect(await rowOf(tx, HOTEL)).toEqual({ trip_id: null, trip_category_id: null, ...UNCHANGED });
    });
  });

  it.each([
    ["another user's trip", `trip_id = '${tripIds(OTHER).trip}', trip_category_id = null`, /transactions_trip_fkey/],
    ["another trip's category", `trip_category_id = '${OTHER_TRIP_FOOD}'`, /transactions_trip_category_fkey/],
    ["a new trip while it keeps the old one's category", `trip_id = '${OTHER_TRIP}'`, /transactions_trip_category_fkey/],
  ])("refuses %s", async (_name, change, reason) => {
    // Checked at the end of the statement, so it has to be the last one.
    await expect(asOwner((tx) => tx.exec(setRow(change)))).rejects.toThrow(reason);
  });

  it("refuses a trip category with no trip", async () => {
    await expect(
      asOwner((tx) =>
        tx.exec(`update public.transactions set trip_category_id = '${LODGING}' where fingerprint = 'seeded'`),
      ),
    ).rejects.toThrow(/trip_category_needs_a_trip/);
  });

  it.each(["type = 'personal'", "type = null", "hidden = true"])("stays when %s", async (change) => {
    await asOwner(async (tx) => {
      await tx.exec(setRow(change));
      expect(await rowOf(tx, HOTEL)).toMatchObject({ trip_id: TRIP, trip_category_id: LODGING });
    });
  });
});

describe("deleting", () => {
  it("a trip keeps its rows as they were, and takes them out of it", async () => {
    await asOwner(async (tx) => {
      await tx.exec(`delete from public.trips where id = '${TRIP}'`);

      for (const row of [HOTEL, TRAIN]) {
        expect(await rowOf(tx, row)).toEqual({ trip_id: null, trip_category_id: null, ...UNCHANGED });
      }
      const { rows } = await tx.query("select id from public.trip_categories");
      expect(rows).toEqual([{ id: OTHER_TRIP_FOOD }]);
    });
  });

  it("a trip category leaves its rows in the trip", async () => {
    await asOwner(async (tx) => {
      await tx.exec(`delete from public.trip_categories where id = '${LODGING}'`);
      expect(await rowOf(tx, HOTEL)).toEqual({ trip_id: TRIP, trip_category_id: null, ...UNCHANGED });
    });
  });

  it("a row leaves its trip and the trip's categories", async () => {
    await asOwner(async (tx) => {
      await tx.exec(`delete from public.transactions where id = '${HOTEL}'`);
      const { rows } = await tx.query("select id from public.trip_categories where trip_id = $1", [TRIP]);
      expect(rows).toEqual([{ id: LODGING }]);
    });
  });
});

describe("a trip", () => {
  const category = (columns: string, values: string) =>
    `insert into public.trip_categories (trip_id, ${columns}) values ('${TRIP}', ${values})`;

  it.each([
    ["a name that's used", "insert into public.trips (name) values ('Second Trip')", /unique constraint/],
    ["an empty name", "insert into public.trips (name) values (' ')", /check constraint/],
    ["a category name it has", category("name", "'Lodging'"), /unique constraint/],
    ["a category with an empty name", category("name", "''"), /check constraint/],
    ["a plan below zero", category("name, planned_minor", "'Food', -1"), /planned_minor/],
    ["a plan in euros", category("name, currency", "'Food', 'EUR'"), /currency/],
    [
      "a category on another user's trip",
      `insert into public.trip_categories (trip_id, name) values ('${tripIds(OTHER).trip}', 'Food')`,
      /foreign key/,
    ],
  ])("refuses %s", async (_name, sql, reason) => {
    await expect(asOwner((tx) => tx.exec(sql))).rejects.toThrow(reason);
  });

  it("can have a category name another trip has, a plan of zero, and no plan", async () => {
    await asOwner(async (tx) => {
      await tx.exec(category("name, planned_minor", "'Food', 0"));
      await tx.exec(category("name", "'Flights'"));

      const { rows } = await tx.query(
        "select name, planned_minor::float8 as planned from public.trip_categories where trip_id = $1 order by name",
        [TRIP],
      );
      expect(rows).toEqual([
        { name: "Flights", planned: null },
        { name: "Food", planned: 0 },
        { name: "Lodging", planned: 60000 },
      ]);
    });
  });
});

// Each builds a database from the migrations, which takes seconds on a busy machine.
describe("the migration", { timeout: 30_000 }, () => {
  it("changes no stored row, and puts none in a trip", async () => {
    const own = await createDatabaseBefore(MIGRATION);
    await own.exec(insertUser(OWNER));
    await own.exec(insertLinkedRows(OWNER));
    const stored = async () => (await own.query("select * from public.transactions order by id")).rows as object[];
    const before = await stored();

    await applyMigration(own, MIGRATION);

    expect(before).toHaveLength(3);
    expect(await stored()).toEqual(before.map((row) => ({ ...row, trip_id: null, trip_category_id: null })));
    await own.close();
  });

  it("can be undone with its own lines, which bring back the old schema and keep every row", async () => {
    const own = await createDatabaseBefore(MIGRATION);
    const before = await schemaOf(own);
    await own.exec(insertUser(OWNER));
    await applyMigration(own, MIGRATION);
    await own.exec(insertTrip(OWNER));

    await own.exec(undoLinesIn(MIGRATION));

    expect(await schemaOf(own)).toEqual(before);
    const { rows } = await own.query("select type, amount_minor::float8 as amount_minor from public.transactions");
    expect(rows).toEqual([{ type: "spending", amount_minor: -1250 }]);
    await own.close();
  });
});
