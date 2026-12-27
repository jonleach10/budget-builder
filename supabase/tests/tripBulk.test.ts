import type { PGlite } from "@electric-sql/pglite";
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { expectReports } from "@/features/monitoring/__fixtures__/expectReports";
import { ignoreReports } from "@/features/monitoring/__fixtures__/fakeReporter";
import { takeReports } from "@/features/monitoring/__fixtures__/reportsByRoute";
import { saveReimbursementAction } from "@/features/reimbursements/actions";
import type { Countries } from "@/features/settings/countries";
import type { RowInTrip } from "@/features/trips/bulkTrip";
import { addRowsToTripAction } from "@/features/trips/bulkTripActions";
import { loadRowsForTrip } from "@/features/trips/loadBulkTrip";
import { loadTripsList } from "@/features/trips/loadTrips";
import { toRowTrip, type RowTrip } from "@/features/trips/rowTrip";
import { dollars } from "@/features/trips/tripTexts";
import { databaseClient } from "./databaseClient";
import { createTestDatabase, insertTransaction, insertTrip, OTHER, OWNER, tripIds } from "./harness";
import { recordingClient } from "./recordingClient";

/** Several rows put in a trip at once, on the real tables, keys and rules. */

const app = vi.hoisted(() => ({ client: null as unknown as SupabaseClient }));

vi.mock("@/features/auth/requireSession", () => ({
  requireSession: async () => undefined,
  serverClient: async () => app.client,
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/features/monitoring/report", () => import("@/features/monitoring/__fixtures__/reportsByRoute"));

const id = (last: string) => `00000000-0000-4000-8000-0000000000${last}`;
const [HOTEL, TAXI, DINNER, TRAIN, FRIEND] = [id("c1"), id("c2"), id("c3"), id("c4"), id("c5")];
const GIRO = id("d1");
const { trip: LAKE, category: LODGING } = tripIds(OWNER);
/** Made again before each test, because some change it. */
const [CITY, MUSEUMS] = [id("e1"), id("e2")];

const IN_LODGING: RowTrip = { tripId: LAKE, tripCategoryId: LODGING };
const IN_MUSEUMS: RowTrip = { tripId: CITY, tripCategoryId: MUSEUMS };
const IN_CITY: RowTrip = { tripId: CITY, tripCategoryId: null };

let db: PGlite;

beforeAll(async () => {
  db = await createTestDatabase();
  await db.exec(`
    ${insertTrip(OWNER)};
    ${insertTrip(OTHER)};
    insert into public.accounts (id, user_id, name, last_four, format, currency, country)
      values ('${GIRO}', '${OWNER.id}', 'Girokonto', '3333', 'commerzbank', 'EUR', 'DE')`);
}, 60_000);

const spent = (minor: number) => ({
  type: "'spending'",
  category_id: `'${OWNER.categoryId}'`,
  category_source: "'manual'",
  amount_minor: String(minor),
  base_amount_minor: String(minor),
});

/**
 * A $600.00 hotel in the lake trip under Lodging. In no trip: a $40.00 taxi, a $200.00
 * dinner, a train of €40.00 at 1.10, and $100.00 from a friend with no type.
 */
beforeEach(async () => {
  takeReports();
  app.client = databaseClient(db);
  await db.exec(`
    delete from public.reimbursement_links where user_id = '${OWNER.id}';
    delete from public.transactions where user_id = '${OWNER.id}';
    delete from public.trips where id = '${CITY}';
    insert into public.trips (id, user_id, name) values ('${CITY}', '${OWNER.id}', 'City Trip');
    insert into public.trip_categories (id, user_id, trip_id, name)
      values ('${MUSEUMS}', '${OWNER.id}', '${CITY}', 'Museums');
    ${insertTransaction(OWNER, "hotel", {
      ...spent(-60000),
      id: `'${HOTEL}'`,
      trip_id: `'${LAKE}'`,
      trip_category_id: `'${LODGING}'`,
    })};
    ${insertTransaction(OWNER, "taxi", { ...spent(-4000), id: `'${TAXI}'` })};
    ${insertTransaction(OWNER, "dinner", { ...spent(-20000), id: `'${DINNER}'` })};
    ${insertTransaction(OWNER, "train", {
      ...spent(-4000),
      id: `'${TRAIN}'`,
      account_id: `'${GIRO}'`,
      currency: "'EUR'",
      base_amount_minor: "-4400",
      base_rate: "'1.10'",
    })};
    ${insertTransaction(OWNER, "friend", {
      id: `'${FRIEND}'`,
      amount_minor: "10000",
      base_amount_minor: "10000",
    })}`);
});

/** What each row's trip is, in the order asked for. */
async function tripsOf(...rows: string[]): Promise<(RowTrip | null)[]> {
  const { rows: found } = await db.query<{ id: string; trip_id: string | null; trip_category_id: string | null }>(
    "select id, trip_id, trip_category_id from public.transactions where id = any($1::uuid[])",
    [rows],
  );
  return rows.map((row) => {
    const stored = found.find((one) => one.id === row);
    if (stored === undefined) throw new Error("Expected the row.");
    return toRowTrip(stored);
  });
}

/** As another tab would. */
const moveTo = (trip: RowTrip | null, row: string) =>
  db.query("update public.transactions set trip_id = $1, trip_category_id = $2 where id = $3", [
    trip?.tripId ?? null,
    trip?.tripCategoryId ?? null,
    row,
  ]);

async function open(rows: readonly string[], countries: Countries = "us-and-germany") {
  const result = await loadRowsForTrip(app.client, rows, countries, ignoreReports);
  if (!result.ok) throw new Error(result.message);
  return result.read;
}

/** What each trip spent, by the list. */
async function spentIn(): Promise<Record<string, string>> {
  const list = await loadTripsList("us-and-germany");
  if (list === null) throw new Error("Expected the trips.");
  return Object.fromEntries(list.trips.map(({ name, spent: total }) => [name, total]));
}

const DONE = { ok: true, added: 0, changed: 0, already: 0, moved: 0, split: 0, missing: 0 };

describe("adding rows to a trip", () => {
  it("adds and moves them with the category, and both trips' totals follow", async () => {
    expect(await spentIn()).toEqual({ "Synthetic Trip": "$600.00", "City Trip": "$0.00" });
    const { rows } = await open([HOTEL, TAXI, DINNER]);

    expect(await addRowsToTripAction(rows, IN_MUSEUMS)).toEqual({ ...DONE, added: 3 });

    expect(await tripsOf(HOTEL, TAXI, DINNER, TRAIN)).toEqual([IN_MUSEUMS, IN_MUSEUMS, IN_MUSEUMS, null]);
    expect(await spentIn()).toEqual({ "Synthetic Trip": "$0.00", "City Trip": "$840.00" });
  });

  it("leaves nothing of the old trip's category behind, and changes nothing else", async () => {
    const all = async () =>
      (await db.query<Record<string, unknown>>("select * from public.transactions where id = $1", [HOTEL])).rows[0];
    const before = await all();

    await addRowsToTripAction((await open([HOTEL])).rows, IN_CITY);

    expect(await all()).toEqual({ ...before, trip_id: CITY, trip_category_id: null });
  });

  it("takes a row with no type, which is in no trip's total yet", async () => {
    const { rows, counted } = await open([FRIEND]);

    expect(counted).toEqual({ minor: 0, rows: 0 });
    expect(await addRowsToTripAction(rows, IN_CITY)).toEqual({ ...DONE, added: 1 });
    expect(await tripsOf(FRIEND)).toEqual([IN_CITY]);
  });

  it("keeps the category of a row that's in the trip already, when none is selected", async () => {
    const { rows } = await open([HOTEL, TAXI]);

    expect(await addRowsToTripAction(rows, { tripId: LAKE, tripCategoryId: null })).toEqual({
      ...DONE,
      added: 1,
      already: 1,
    });
    expect(await tripsOf(HOTEL, TAXI)).toEqual([IN_LODGING, { tripId: LAKE, tripCategoryId: null }]);
  });

  it("counts a row that only gets another trip category apart from the ones it adds", async () => {
    await moveTo(IN_CITY, HOTEL);
    const { rows } = await open([HOTEL, TAXI]);

    expect(await addRowsToTripAction(rows, IN_MUSEUMS)).toEqual({ ...DONE, added: 1, changed: 1 });
    expect(await tripsOf(HOTEL, TAXI)).toEqual([IN_MUSEUMS, IN_MUSEUMS]);
  });

  it("writes more rows than one batch, and reads nothing when all of them were added", async () => {
    const many = Array.from({ length: 150 }, (_, index) => `00000000-0000-4000-9000-${String(index).padStart(12, "0")}`);
    await db.exec(
      many.map((row, index) => insertTransaction(OWNER, `many-${index}`, { ...spent(-100), id: `'${row}'` })).join(";"),
    );
    const { rows } = await open(many);
    const recorder = recordingClient(databaseClient(db));
    app.client = recorder.client;

    expect(await addRowsToTripAction(rows, IN_CITY)).toEqual({ ...DONE, added: 150 });

    expect(recorder.requests.map(({ calls, rows: changed }) => [calls[0].split("(")[0], changed])).toEqual([
      ["update", 100],
      ["update", 50],
    ]);
    expect(await spentIn()).toMatchObject({ "City Trip": "$150.00" });
  });

  it("finds them there when the same save is sent again after a lost reply", async () => {
    const { rows } = await open([HOTEL, TAXI, DINNER]);
    await addRowsToTripAction(rows, IN_MUSEUMS);

    expect(await addRowsToTripAction(rows, IN_MUSEUMS)).toEqual({ ...DONE, already: 3 });
    expect(await tripsOf(HOTEL, TAXI, DINNER)).toEqual([IN_MUSEUMS, IN_MUSEUMS, IN_MUSEUMS]);
  });
});

describe("a row that changed since the dialog read it", () => {
  it.each<[string, string, RowTrip | null]>([
    ["put in another trip", TAXI, IN_LODGING],
    ["taken out of its trip", HOTEL, null],
    // Its category would go without a word.
    ["put in the same trip under another category", TAXI, IN_CITY],
  ])("stays where another tab left it when it was %s", async (_name, row, now) => {
    const { rows } = await open([row, DINNER]);
    await moveTo(now, row);

    expect(await addRowsToTripAction(rows, IN_MUSEUMS)).toEqual({ ...DONE, added: 1, moved: 1 });
    expect(await tripsOf(row, DINNER)).toEqual([now, IN_MUSEUMS]);
  });

  it("isn't added when it was split, and its parts keep their trips", async () => {
    const { rows } = await open([TAXI, DINNER]);
    const { error } = await app.client.rpc("set_split", {
      p_transaction_id: DINNER,
      p_parts: [
        { amount_minor: -15000, type: "spending", category_id: OWNER.categoryId, note: "Food" },
        { amount_minor: -5000, type: "personal", category_id: null, note: null },
      ],
    });
    expect(error).toBeNull();

    expect(await addRowsToTripAction(rows, IN_MUSEUMS)).toEqual({ ...DONE, added: 1, split: 1 });
    expect(await tripsOf(TAXI, DINNER)).toEqual([IN_MUSEUMS, null]);
    expect(await spentIn()).toMatchObject({ "City Trip": "$40.00" });
    expect((await open([TAXI, DINNER])).rows.map((row) => row.id)).toEqual([TAXI]);
  });

  it("is refused in words when it's the only one", async () => {
    const { rows } = await open([TAXI]);
    await moveTo(IN_LODGING, TAXI);

    expect(await addRowsToTripAction(rows, IN_MUSEUMS)).toEqual({
      ok: false,
      message:
        "1 row wasn't added, because its trip has changed since you selected it. Close this, then open it again.",
    });
    expectReports(takeReports().reported, []);
  });
});

describe("a trip that can't be chosen", () => {
  it.each<[string, RowTrip]>([
    ["deleted trip", { tripId: id("ee"), tripCategoryId: null }],
    ["deleted trip category", { tripId: CITY, tripCategoryId: id("ee") }],
    ["category of another trip", { tripId: CITY, tripCategoryId: LODGING }],
    ["trip of another user", { tripId: tripIds(OTHER).trip, tripCategoryId: null }],
  ])("changes nothing for a %s, and isn't reported", async (_name, trip) => {
    const { rows } = await open([HOTEL, TAXI]);

    expect(await addRowsToTripAction(rows, trip)).toEqual({
      ok: false,
      message:
        "These rows weren't saved, because the trip or trip category you selected no longer exists. Close this, then open it again.",
    });
    expect(await tripsOf(HOTEL, TAXI)).toEqual([IN_LODGING, null]);
    expectReports(takeReports().reported, []);
  });
});

describe("another user's row", () => {
  it("isn't read or changed, and is said to be gone", async () => {
    const theirs = tripIds(OTHER).row;
    const [before] = await tripsOf(theirs);

    expect((await open([theirs, TAXI])).rows).toEqual([{ id: TAXI, trip: null }]);

    // As something other than the dialog could send it.
    const sent: RowInTrip[] = [{ id: theirs, trip: before }, { id: TAXI, trip: null }];
    expect(await addRowsToTripAction(sent, IN_CITY)).toEqual({ ...DONE, added: 1, missing: 1 });
    expect(await tripsOf(theirs)).toEqual([before]);
  });
});

describe("what the dialog reads", () => {
  it("counts what the trip's own total then shows, less what was paid back, in stored dollars", async () => {
    const link = { paymentId: DINNER, amountMinor: 10000, countedMinor: 10000 };
    expect(await saveReimbursementAction(FRIEND, { links: [link] })).toEqual({ ok: true });
    await db.query("update public.transactions set hidden = true where id = $1", [TAXI]);

    const { rows, counted } = await open([HOTEL, TAXI, DINNER, TRAIN]);
    // 600.00, 200.00 less 100.00, and 44.00. The taxi is hidden.
    expect(counted).toEqual({ minor: 74400, rows: 3 });

    expect(await addRowsToTripAction(rows, IN_CITY)).toEqual({ ...DONE, added: 4 });
    expect(await spentIn()).toMatchObject({ "City Trip": dollars(counted.minor) });
  });

  it("takes one round trip, for more rows than one request asks for too", async () => {
    const recorder = recordingClient(databaseClient(db));
    const none = Array.from({ length: 120 }, (_, index) => `00000000-0000-4000-9000-${String(index).padStart(12, "0")}`);

    const result = await loadRowsForTrip(recorder.client, [HOTEL, ...none], "us-and-germany", ignoreReports);

    expect(result).toMatchObject({
      ok: true,
      read: {
        choices: [
          { id: CITY, name: "City Trip", categories: [{ id: MUSEUMS, name: "Museums" }] },
          { id: LAKE, name: "Synthetic Trip", categories: [{ id: LODGING, name: "Lodging" }] },
        ],
        rows: [{ id: HOTEL, trip: IN_LODGING }],
      },
    });
    expect(recorder.rounds()).toBe(1);
    // Two for the rows, and one each for links, accounts, categories, trips and their categories.
    expect(recorder.requests).toHaveLength(7);
  });

  it("leaves out rows on an account that US Only hides", async () => {
    expect(await open([TAXI, TRAIN], "us-only")).toMatchObject({
      rows: [{ id: TAXI, trip: null }],
      counted: { minor: 4000, rows: 1 },
    });
  });
});
