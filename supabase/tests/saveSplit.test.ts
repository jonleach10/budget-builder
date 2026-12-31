import type { PGlite } from "@electric-sql/pglite";
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { expectReports } from "@/features/monitoring/__fixtures__/expectReports";
import { takeReports } from "@/features/monitoring/__fixtures__/reportsByRoute";
import { removeSplitAction, saveSplitAction } from "@/features/splits/actions";
import { loadShopBills } from "@/features/splits/loadBills";
import {
  changeSplitForm,
  openSplitForm,
  partsToSave,
  type PartToSave,
  type SplitForm,
} from "@/features/splits/splitForm";
import { inPositionOrder } from "@/lib/ordering";
import { databaseClient } from "./databaseClient";
import { createTestDatabase, insertTransaction, insertTrip, OTHER, OWNER, tripIds } from "./harness";

/** The Split form's own requests, on the real function, its keys and its rules. */

const app = vi.hoisted(() => ({ client: null as unknown as SupabaseClient }));

vi.mock("@/features/auth/requireSession", () => ({
  requireSession: async () => undefined,
  serverClient: async () => app.client,
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/features/monitoring/report", () => import("@/features/monitoring/__fixtures__/reportsByRoute"));

const id = (last: string) => `00000000-0000-4000-8000-0000000000${last}`;
const [BILL, FRIEND, NOT_MINE] = [id("c1"), id("d1"), id("f1")];
const [GIRO, EDUCATION, NO_CATEGORY] = [id("aa"), id("ab"), id("ac")];
const { trip: TRIP, category: LODGING } = tripIds(OWNER);
const SECOND_TRIP = id("b1");
/** Made by the tests that delete it, and taken out before each one. */
const [SHORT_TRIP, SHORT_CATEGORY] = [id("b2"), id("b3")];
const SHORT = { tripId: SHORT_TRIP, tripCategoryId: SHORT_CATEGORY };

const IN_LODGING = { trip_id: TRIP, trip_category_id: LODGING };
const IN_SECOND = { trip_id: SECOND_TRIP, trip_category_id: null };
const NO_TRIP = { trip_id: null, trip_category_id: null };

let db: PGlite;

beforeAll(async () => {
  db = await createTestDatabase();
  await db.exec(`
    insert into public.accounts (id, user_id, name, last_four, format, currency, country)
      values ('${GIRO}', '${OWNER.id}', 'Girokonto', '3333', 'commerzbank', 'EUR', 'DE');
    insert into public.categories (id, user_id, name) values ('${EDUCATION}', '${OWNER.id}', 'Education');
    ${insertTrip(OWNER)};
    ${insertTrip(OTHER)};
    insert into public.trips (id, user_id, name) values ('${SECOND_TRIP}', '${OWNER.id}', 'Second Trip');
    ${insertTransaction(OTHER, "not-mine", { id: `'${NOT_MINE}'`, type: "'spending'" })}`);
  app.client = databaseClient(db);
}, 60_000);

/** A $37.96 bill in review, in no trip. */
beforeEach(async () => {
  takeReports();
  await db.exec(`
    delete from public.transactions where user_id = '${OWNER.id}';
    delete from public.trips where id = '${SHORT_TRIP}';
    ${insertTransaction(OWNER, "bill", {
      id: `'${BILL}'`,
      posted_on: "'2026-12-16'",
      description: "'SYNTHETIC BILL'",
      amount_minor: "-3796",
      base_amount_minor: "-3796",
    })}`);
});

type Stored = { id: string } & typeof NO_TRIP;

async function partsOf(row = BILL): Promise<Stored[]> {
  const { rows } = await db.query<Stored>(
    `select id, amount_minor, type, category_id, note, trip_id, trip_category_id
     from public.transaction_parts where transaction_id = $1 order by position`,
    [row],
  );
  return rows;
}

async function rowOf(row = BILL) {
  const { rows } = await db.query(
    "select type, category_id, trip_id, trip_category_id from public.transactions where id = $1",
    [row],
  );
  return rows[0];
}

const part = (
  amountMinor: number,
  name: string,
  storedId: string | null = null,
  categoryId: string | null = EDUCATION,
): PartToSave => ({
  storedId,
  amountMinor,
  type: categoryId === null ? "personal" : "spending",
  categoryId,
  name,
});

const TWO = [part(-3000, "  Book "), part(-796, " ", null, null)];

const split = (parts: readonly PartToSave[] = TWO, shown: readonly string[] | null = null) =>
  saveSplitAction(BILL, { parts, shown });

const idsOf = async () => (await partsOf()).map((stored) => stored.id);

async function historyIn(countries: "us-only" | "us-and-germany" = "us-and-germany") {
  const history = await loadShopBills(app.client, BILL, countries, () => undefined);
  if (history === null || history === "missing") throw new Error("Expected the bills.");
  return history;
}

/** The bill split in two, both parts in the short trip's one category. */
async function splitInShortTrip(): Promise<void> {
  await db.exec(`
    insert into public.trips (id, user_id, name) values ('${SHORT_TRIP}', '${OWNER.id}', 'Short Trip');
    insert into public.trip_categories (id, user_id, trip_id, name)
      values ('${SHORT_CATEGORY}', '${OWNER.id}', '${SHORT_TRIP}', 'Food');
    update public.transactions set trip_id = '${SHORT_TRIP}', trip_category_id = '${SHORT_CATEGORY}'
      where id = '${BILL}'`);
  expect(await split()).toEqual({ ok: true });
}

/** Edit Split as it opens on the stored parts, with $1.00 of the second put into a new one. */
async function withNewPart(): Promise<SplitForm> {
  const history = await historyIn();
  const stored = inPositionOrder(history.parts.filter(({ transactionId }) => transactionId === BILL));
  const opened = openSplitForm(
    { id: BILL, postedOn: "2026-12-16", amount: { minor: -3796, currency: "USD" } },
    stored.map((one) => ({ ...one, categoryId: one.category, minor: one.amount.minor })),
    [EDUCATION],
  );
  const read = changeSplitForm(opened, { do: "learn", history, trips: history.trips });
  const lowered = changeSplitForm(read, { do: "amount", key: read.parts[1].key, amount: "6.96" });
  const added = changeSplitForm(lowered, { do: "addLeft" });
  return changeSplitForm(added, { do: "choice", key: added.parts[2].key, choice: EDUCATION });
}

describe("a first split", () => {
  it("stores every part in order, and the row has no category of its own", async () => {
    expect(await split()).toEqual({ ok: true });

    expect(await partsOf()).toEqual([
      { id: expect.any(String), amount_minor: -3000, type: "spending", category_id: EDUCATION, note: "Book", ...NO_TRIP },
      { id: expect.any(String), amount_minor: -796, type: "personal", category_id: null, note: null, ...NO_TRIP },
    ]);
    expect(await rowOf()).toEqual({ type: "split", category_id: null, ...NO_TRIP });
  });

  it("says it's done when it's sent again after a lost reply, and writes nothing", async () => {
    await split();
    const before = await idsOf();

    expect(await split()).toEqual({ ok: true });
    expect(await idsOf()).toEqual(before);
  });

  it("is refused when another tab split the row differently meanwhile", async () => {
    await split([part(-1000, "A"), part(-2796, "B")]);
    const before = await partsOf();

    expect(await split()).toMatchObject({
      ok: false,
      message: expect.stringContaining("has changed since you opened it"),
    });
    expect(await partsOf()).toEqual(before);
  });

  it("gives every part the trip the row was in", async () => {
    await db.exec(`update public.transactions set trip_id = '${TRIP}', trip_category_id = '${LODGING}' where id = '${BILL}'`);

    expect(await split()).toEqual({ ok: true });
    expect(await partsOf()).toEqual([expect.objectContaining(IN_LODGING), expect.objectContaining(IN_LODGING)]);
  });
});

describe("a part's trip, when the split is edited", () => {
  /** Two parts, the first in Lodging and the second as given. */
  async function splitInTrips(second: typeof IN_LODGING | typeof IN_SECOND | typeof NO_TRIP) {
    await split();
    const [first, other] = await idsOf();
    const put = (one: string, { trip_id, trip_category_id }: typeof second) =>
      db.query("update public.transaction_parts set trip_id = $1, trip_category_id = $2 where id = $3", [
        trip_id,
        trip_category_id,
        one,
      ]);
    await put(first, IN_LODGING);
    await put(other, second);
    return [first, other];
  }

  it.each<[string, typeof IN_LODGING | typeof IN_SECOND | typeof NO_TRIP]>([
    ["the same trip", IN_LODGING],
    ["another trip", IN_SECOND],
    ["no trip", NO_TRIP],
  ])("stays with its part, whatever else changes: %s", async (_name, second) => {
    const shown = await splitInTrips(second);

    // Both renamed, with new amounts and categories, in the other order.
    const edited = [part(-1000, "Second", shown[1]), part(-2796, "First", shown[0], null)];
    expect(await split(edited, shown)).toEqual({ ok: true });

    expect(await partsOf()).toEqual([
      expect.objectContaining({ note: "Second", ...second }),
      expect.objectContaining({ note: "First", ...IN_LODGING }),
    ]);
  });

  it("goes to a new part when they all share it, and to none when they differ", async () => {
    const add = async (shown: string[]) => {
      const edited = [part(-3000, "Book", shown[0]), part(-700, "", shown[1], null), part(-96, "New")];
      expect(await split(edited, shown)).toEqual({ ok: true });
      return (await partsOf())[2];
    };

    expect(await add(await splitInTrips(IN_LODGING))).toMatchObject(IN_LODGING);
    await removeSplitAction(BILL, await idsOf());
    await db.exec(`update public.transactions set trip_id = null where id = '${BILL}'`);
    expect(await add(await splitInTrips(IN_SECOND))).toMatchObject(NO_TRIP);
  });

  it("changes for the part the owner chose one for, while the others keep theirs", async () => {
    const shown = await splitInTrips(IN_SECOND);
    const [first, second] = [part(-3000, "Book", shown[0]), part(-796, "", shown[1], null)];

    const moved = [first, { ...second, trip: { tripId: TRIP, tripCategoryId: null } }];
    expect(await split(moved, shown)).toEqual({ ok: true });
    expect(await partsOf()).toEqual([
      expect.objectContaining(IN_LODGING),
      expect.objectContaining({ trip_id: TRIP, trip_category_id: null }),
    ]);

    // Sent again after a lost reply, then one is taken out of its trip.
    const stored = await idsOf();
    expect(await split(moved, shown)).toEqual({ ok: true });
    expect(await idsOf()).toEqual(stored);
    const out = [{ ...first, storedId: stored[0], trip: null }, { ...second, storedId: stored[1] }];
    expect(await split(out, stored)).toEqual({ ok: true });
    expect(await partsOf()).toEqual([
      expect.objectContaining(NO_TRIP),
      expect.objectContaining({ trip_id: TRIP, trip_category_id: null }),
    ]);
  });

  it("is the one the form shows, on a new part too, and sending it again after a lost reply writes nothing", async () => {
    await splitInShortTrip();
    const shown = await idsOf();
    const parts = partsToSave(await withNewPart()) ?? [];

    expect(await split(parts, shown)).toEqual({ ok: true });
    const stored = await partsOf();
    expect(stored).toEqual(
      Array(3).fill(expect.objectContaining({ trip_id: SHORT_TRIP, trip_category_id: SHORT_CATEGORY })),
    );
    expect(await split(parts, shown)).toEqual({ ok: true });
    expect(await partsOf()).toEqual(stored);
  });

  it("goes with a part that's removed, and the others keep theirs", async () => {
    await split([part(-3000, "A"), part(-700, "B"), part(-96, "C")]);
    const shown = await idsOf();
    await db.exec(`update public.transaction_parts set trip_id = '${SECOND_TRIP}' where id = '${shown[1]}'`);

    expect(await split([part(-3000, "A", shown[0]), part(-796, "B", shown[1])], shown)).toEqual({ ok: true });
    expect(await partsOf()).toEqual([expect.objectContaining(NO_TRIP), expect.objectContaining(IN_SECOND)]);
  });
});

describe("a save that can't be made", () => {
  it.each<[string, string, string]>([
    ["hidden", "hidden = true", "this row is hidden, part of a transfer"],
    ["income by now", "type = 'income'", "no longer Spending or Personal"],
  ])("says why when the row is %s", async (_name, change, said) => {
    await db.exec(`update public.transactions set ${change} where id = '${BILL}'`);

    expect(await split()).toMatchObject({ ok: false, message: expect.stringContaining(said) });
    expect(await partsOf()).toEqual([]);
    expectReports(takeReports().reported, []);
  });

  it("says a reimbursement is linked", async () => {
    await db.exec(`
      update public.transactions set type = 'spending' where id = '${BILL}';
      ${insertTransaction(OWNER, "friend", { id: `'${FRIEND}'`, amount_minor: "1000", base_amount_minor: "1000" })}`);
    const { error } = await app.client.rpc("set_reimbursement", {
      p_reimbursement_id: FRIEND,
      p_links: [{ payment_id: BILL, amount_minor: 1000, counted_minor: 1000 }],
    });
    expect(error).toBeNull();

    expect(await split()).toMatchObject({
      ok: false,
      message: expect.stringContaining("a reimbursement is linked to this payment"),
    });
    expect(await rowOf()).toMatchObject({ type: "spending" });
  });

  it("says a category is gone", async () => {
    expect(await split([part(-3000, "A", null, NO_CATEGORY), part(-796, "B")])).toMatchObject({
      ok: false,
      message: expect.stringContaining("a category you selected no longer exists"),
    });
    expectReports(takeReports().reported, []);
  });

  it.each([
    ["trip", { tripId: NO_CATEGORY, tripCategoryId: null }],
    ["trip category", { tripId: TRIP, tripCategoryId: NO_CATEGORY }],
    ["trip category of another trip", { tripId: SECOND_TRIP, tripCategoryId: LODGING }],
    ["trip of another user", { tripId: tripIds(OTHER).trip, tripCategoryId: null }],
  ])("says a %s is gone, and stores nothing", async (_name, trip) => {
    expect(await split([{ ...part(-3000, "A"), trip }, part(-796, "B")])).toMatchObject({
      ok: false,
      message: expect.stringContaining("the trip or trip category of a part no longer exists"),
    });
    expect(await partsOf()).toEqual([]);
    expectReports(takeReports().reported, []);
  });

  it.each([
    ["trip", `delete from public.trips where id = '${SHORT_TRIP}'`],
    ["trip category", `delete from public.trip_categories where id = '${SHORT_CATEGORY}'`],
  ])("says a %s deleted after the form opened is gone, though nobody touched it, and changes nothing", async (_name, deleteIt) => {
    await splitInShortTrip();
    const shown = await idsOf();
    const parts = partsToSave(await withNewPart()) ?? [];
    expect(parts.map(({ trip }) => trip)).toEqual(Array(3).fill(SHORT));

    await db.exec(deleteIt);
    const before = await partsOf();

    expect(await split(parts, shown)).toMatchObject({
      ok: false,
      message: expect.stringContaining("the trip or trip category of a part no longer exists"),
    });
    expect(await partsOf()).toEqual(before);
    expectReports(takeReports().reported, []);
  });

  it.each([NOT_MINE, id("ff")])("says the row is gone, also for another user's: %s", async (row) => {
    expect(await saveSplitAction(row, { parts: TWO, shown: null })).toMatchObject({
      ok: false,
      message: expect.stringContaining("no longer exists"),
    });
    expect(await partsOf(row)).toEqual([]);
  });
});

describe("Remove Split", () => {
  it("deletes the parts and sends the row back to review, once or twice", async () => {
    await split();
    const shown = await idsOf();

    // The second time is after a lost reply.
    for (let time = 0; time < 2; time += 1) {
      expect(await removeSplitAction(BILL, shown)).toEqual({ ok: true });
      expect(await partsOf()).toEqual([]);
      expect(await rowOf()).toEqual({ type: "spending", category_id: null, ...NO_TRIP });
    }
  });

  it("is refused from a tab that shows an older split", async () => {
    await split();
    const old = await idsOf();
    await split([part(-1000, "A", old[0]), part(-2796, "B", old[1])], old);

    expect(await removeSplitAction(BILL, old)).toMatchObject({
      ok: false,
      message: expect.stringContaining("has changed since you opened it"),
    });
    expect(await partsOf()).toHaveLength(2);
  });
});

describe("the shop's bills", () => {
  const bill = (name: string, extra: Record<string, string>) =>
    insertTransaction(OWNER, name, { id: `'${id(name)}'`, description: "'SYNTHETIC BILL'", ...extra });

  const idsIn = async (countries?: "us-only") =>
    (await historyIn(countries)).rows.map((row) => row.id.slice(-2)).sort();

  it("are the same merchant's, in the same currency, from 13 months back, with their parts", async () => {
    await db.exec(`
      ${bill("01", { posted_on: "'2026-11-14'", description: "'synthetic bill'", note: "'App bill'" })};
      ${bill("02", { posted_on: "'2025-11-15'" })};
      ${bill("03", { posted_on: "'2027-01-16'" })};
      ${bill("11", { posted_on: "'2025-11-14'" })};
      ${bill("12", { description: "'SYNTHETIC BILLS'" })};
      ${bill("13", { ppd_id: "'000111222'" })};
      ${bill("14", { hidden: "true" })};
      ${bill("15", { account_id: `'${GIRO}'`, currency: "'EUR'" })}`);
    await split();

    expect(await idsIn()).toEqual(["01", "02", "03", "c1"]);

    const history = await historyIn();
    expect(history.rows.find((row) => row.id === id("01"))).toEqual({
      id: id("01"),
      postedOn: "2026-11-14",
      amount: { minor: -1250, currency: "USD" },
      type: null,
      category: null,
      hidden: false,
      name: "App bill",
    });
    expect(history.parts.map(({ transactionId, name, amount, category }) => [transactionId, name, amount.minor, category])).toEqual(
      expect.arrayContaining([
        [BILL, "Book", -3000, EDUCATION],
        [BILL, null, -796, null],
      ]),
    );
  });

  it.each<[string, Record<string, string>, Record<string, string>, Record<string, string>]>([
    ["a PPD ID", { ppd_id: "'000111222'" }, { ppd_id: "'000111222'", description: "'OTHER TEXT'" }, { ppd_id: "'000111223'" }],
    ["an Ordering Party ID", { ordering_party_id: "'DE00ZZZ1'" }, { ordering_party_id: "'DE00ZZZ1'" }, {}],
    [
      "text with a removed number",
      { description: "'ORDER [REDACTED] SHOP'" },
      { description: "'Order Shop [REDACTED]'" },
      { description: "'ORDER SHOP'" },
    ],
    [
      "text with signs that mean something in a search",
      { description: "'100%_OFF*SHOP'" },
      { description: "'100%_off*shop'" },
      { description: "'100XXOFFXSHOP'" },
    ],
  ])("go by %s", async (_name, own, same, other) => {
    const set = Object.entries(own).map(([column, value]) => `${column} = ${value}`).join(", ");
    await db.exec(`
      update public.transactions set ${set} where id = '${BILL}';
      ${bill("01", same)};
      ${bill("02", other)}`);

    expect(await idsIn()).toEqual(["01", "c1"]);
  });

  it("come with the trip of each part, and the one they share for a new part", async () => {
    await splitInShortTrip();
    const [first, second] = await idsOf();

    const { trips } = await historyIn();
    expect(trips?.stored).toEqual({ [first]: SHORT, [second]: SHORT });
    expect(trips?.forNew).toEqual(SHORT);
  });

  it("are none for text that names no merchant", async () => {
    await db.exec(`
      update public.transactions set description = '[REDACTED]' where id = '${BILL}';
      ${bill("01", { description: "'[REDACTED]'" })}`);

    expect(await idsIn()).toEqual([]);
  });

  it("leave out a German account's under US Only", async () => {
    await db.exec(`
      ${bill("01", {})};
      ${bill("02", { account_id: `'${GIRO}'` })}`);

    expect(await idsIn()).toEqual(["01", "02", "c1"]);
    expect(await idsIn("us-only")).toEqual(["01", "c1"]);
  });
});
