import type { PGlite } from "@electric-sql/pglite";
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { expectReports } from "@/features/monitoring/__fixtures__/expectReports";
import { takeReports } from "@/features/monitoring/__fixtures__/reportsByRoute";
import { saveReimbursementAction } from "@/features/reimbursements/actions";
import { saveSplitAction } from "@/features/splits/actions";
import type { PartToSave } from "@/features/splits/splitForm";
import { editRowAction } from "@/features/transactions/actions";
import type { RowEdit, ShownRow } from "@/features/transactions/rowEdits";
import { loadRowTrips } from "@/features/trips/loadRowTrips";
import { loadTripsList } from "@/features/trips/loadTrips";
import type { RowTrip } from "@/features/trips/rowTrip";
import { databaseClient } from "./databaseClient";
import { createTestDatabase, insertTransaction, insertTrip, OTHER, OWNER, tripIds } from "./harness";
import { recordingClient } from "./recordingClient";

/** A whole row's trip, as Edit Row reads and saves it, on the real tables, keys and rules. */

const app = vi.hoisted(() => ({ client: null as unknown as SupabaseClient }));

vi.mock("@/features/auth/requireSession", () => ({
  requireSession: async () => undefined,
  serverClient: async () => app.client,
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/features/monitoring/report", () => import("@/features/monitoring/__fixtures__/reportsByRoute"));

const id = (last: string) => `00000000-0000-4000-8000-0000000000${last}`;
const [HOTEL, FRIEND, PARTNER, PAIR] = [id("c1"), id("c2"), id("c3"), id("c4")];
const { trip: LAKE, category: LODGING } = tripIds(OWNER);
/** Made again before each test, because some delete it. */
const [CITY, MUSEUMS] = [id("b1"), id("b2")];

const IN_LODGING: RowTrip = { tripId: LAKE, tripCategoryId: LODGING };
const IN_MUSEUMS: RowTrip = { tripId: CITY, tripCategoryId: MUSEUMS };

let db: PGlite;

beforeAll(async () => {
  db = await createTestDatabase();
  await db.exec(`${insertTrip(OWNER)}; ${insertTrip(OTHER)}`);
}, 60_000);

const spending = {
  type: "'spending'",
  category_id: `'${OWNER.categoryId}'`,
  category_source: "'manual'",
};

/** A $600.00 hotel under Lodging, and $100.00 from a friend with no type, in no trip. */
beforeEach(async () => {
  takeReports();
  app.client = databaseClient(db);
  await db.exec(`
    delete from public.transactions where user_id = '${OWNER.id}';
    delete from public.trips where id = '${CITY}';
    insert into public.trips (id, user_id, name) values ('${CITY}', '${OWNER.id}', 'City Trip');
    insert into public.trip_categories (id, user_id, trip_id, name)
      values ('${MUSEUMS}', '${OWNER.id}', '${CITY}', 'Museums');
    ${insertTransaction(OWNER, "hotel", {
      ...spending,
      id: `'${HOTEL}'`,
      amount_minor: "-60000",
      base_amount_minor: "-60000",
      trip_id: `'${LAKE}'`,
      trip_category_id: `'${LODGING}'`,
    })};
    ${insertTransaction(OWNER, "friend", {
      id: `'${FRIEND}'`,
      amount_minor: "10000",
      base_amount_minor: "10000",
    })}`);
});

async function stored(row = HOTEL) {
  const { rows } = await db.query<Record<string, unknown>>(
    `select type, category_id, note, hidden, transfer_pair_id, trip_id, trip_category_id
     from public.transactions where id = $1`,
    [row],
  );
  return rows[0];
}

const tripOf = async (row = HOTEL) => {
  const { trip_id, trip_category_id } = await stored(row);
  return [trip_id, trip_category_id];
};

/** The hotel as a screen shows it, in the trip the form read. */
const shownIn = (tripId: string | null): ShownRow => ({
  type: "spending",
  categoryId: OWNER.categoryId,
  paired: false,
  tripId,
});

const save = (edit: RowEdit, shown: ShownRow | undefined = shownIn(LAKE), row = HOTEL) =>
  editRowAction(row, edit, shown);

/** As another tab would. */
const moveTo = (trip: RowTrip | null, row = HOTEL) =>
  db.query("update public.transactions set trip_id = $1, trip_category_id = $2 where id = $3", [
    trip?.tripId ?? null,
    trip?.tripCategoryId ?? null,
    row,
  ]);

const CHANGED = {
  ok: false,
  message:
    "This row wasn't saved, because its trip has changed since you opened it. Open the row on Transactions to see its trip.",
};

/** What each trip spent, by the list. */
async function spentIn(): Promise<Record<string, string>> {
  const list = await loadTripsList("us-and-germany");
  if (list === null) throw new Error("Expected the trips.");
  return Object.fromEntries(list.trips.map(({ name, spent }) => [name, spent]));
}

describe("a row's trip", () => {
  it("moves with its category, and the trips' totals follow", async () => {
    expect(await spentIn()).toEqual({ "Synthetic Trip": "$600.00", "City Trip": "$0.00" });

    expect(await save({ trip: IN_MUSEUMS })).toEqual({ ok: true });
    expect(await tripOf()).toEqual([CITY, MUSEUMS]);
    expect(await spentIn()).toEqual({ "Synthetic Trip": "$0.00", "City Trip": "$600.00" });

    expect(await save({ trip: null }, shownIn(CITY))).toEqual({ ok: true });
    expect(await tripOf()).toEqual([null, null]);
    expect(await spentIn()).toEqual({ "Synthetic Trip": "$0.00", "City Trip": "$0.00" });

    expect(await save({ trip: IN_LODGING }, shownIn(null))).toEqual({ ok: true });
    expect(await tripOf()).toEqual([LAKE, LODGING]);
  });

  it("leaves nothing of the old trip's category behind", async () => {
    expect(await save({ trip: { tripId: CITY, tripCategoryId: null } })).toEqual({ ok: true });
    expect(await tripOf()).toEqual([CITY, null]);
  });

  it("changes nothing else, and stays when an edit doesn't name it", async () => {
    const before = await stored();

    await save({ trip: IN_MUSEUMS });
    expect(await stored()).toEqual({ ...before, trip_id: CITY, trip_category_id: MUSEUMS });

    await save({ label: "Hotel", type: "personal", hidden: true });
    expect(await tripOf()).toEqual([CITY, MUSEUMS]);
  });

  it("is saved in one request, with no read, while the row is as shown", async () => {
    const recorder = recordingClient(databaseClient(db));
    app.client = recorder.client;

    expect(await save({ trip: IN_MUSEUMS })).toEqual({ ok: true });
    expect(recorder.requests.map(({ calls }) => calls[0].split("(")[0])).toEqual(["update"]);
  });

  it("takes the counted amount with it, when money came back for the row", async () => {
    const link = { paymentId: HOTEL, amountMinor: 10000, countedMinor: 10000 };
    expect(await saveReimbursementAction(FRIEND, { links: [link] })).toEqual({ ok: true });

    await save({ trip: IN_MUSEUMS });

    expect(await spentIn()).toEqual({ "Synthetic Trip": "$0.00", "City Trip": "$500.00" });
  });
});

describe("a row that another tab moved since", () => {
  it.each<[string, RowTrip | null, RowTrip | null]>([
    ["put in another trip", IN_MUSEUMS, { tripId: LAKE, tripCategoryId: null }],
    ["put in another trip, and is taken out here", IN_MUSEUMS, null],
    // Its category would go without a word.
    ["put in the trip chosen here too, under a category", IN_MUSEUMS, { tripId: CITY, tripCategoryId: null }],
    ["taken out of its trip", null, { tripId: LAKE, tripCategoryId: null }],
  ])("isn't moved back when it was %s", async (_name, now, chosen) => {
    await moveTo(now);
    const before = await stored();

    expect(await save({ trip: chosen, label: "Hotel" })).toEqual(CHANGED);
    expect(await stored()).toEqual(before);
  });

  it("is refused before its pair is removed", async () => {
    await db.exec(`
      update public.transactions set type = 'transfer', category_id = null, category_source = null,
        transfer_pair_id = '${PAIR}' where id = '${HOTEL}';
      ${insertTransaction(OWNER, "partner", {
        id: `'${PARTNER}'`,
        type: "'transfer'",
        transfer_pair_id: `'${PAIR}'`,
      })}`);
    await moveTo(null);
    const shown = { type: "transfer", categoryId: null, paired: true, tripId: LAKE } as const;

    expect(await save({ type: "spending", trip: IN_MUSEUMS }, shown)).toEqual(CHANGED);
    expect(await stored()).toMatchObject({ type: "transfer", transfer_pair_id: PAIR });
  });

  it("still saves what doesn't name a trip", async () => {
    await moveTo(IN_MUSEUMS);

    expect(await save({ label: "Hotel" })).toEqual({ ok: true });
    expect(await stored()).toMatchObject({ note: "Hotel", trip_id: CITY });
  });

  it("isn't one that this save moved itself, whose reply was lost", async () => {
    await save({ trip: IN_MUSEUMS, label: "Hotel" });

    expect(await save({ trip: IN_MUSEUMS, label: "Hotel" })).toEqual({ ok: true });
    expect(await tripOf()).toEqual([CITY, MUSEUMS]);
  });

  it.each<[string, RowTrip | null]>([
    ["back where it was", IN_LODGING],
    ["in no trip", null],
    ["under no category there", { tripId: CITY, tripCategoryId: null }],
  ])("isn't one that this form moved before, so it can be put %s", async (_name, chosen) => {
    await save({ trip: IN_MUSEUMS });

    expect(await save({ trip: chosen }, { ...shownIn(LAKE), sentTrips: [IN_MUSEUMS, { tripId: id("ee"), tripCategoryId: null }] })).toEqual({ ok: true });
    expect(await tripOf()).toEqual([chosen?.tripId ?? null, chosen?.tripCategoryId ?? null]);
  });

  it("is still refused when this form had sent another trip, or something that isn't one", async () => {
    await moveTo(null);

    for (const sentTrips of [[], [IN_MUSEUMS], ["city"], "city"] as unknown as RowTrip[][]) {
      expect(await save({ trip: IN_LODGING }, { ...shownIn(CITY), sentTrips })).toEqual(CHANGED);
    }
  });

  it("is saved when only another field changed meanwhile", async () => {
    await db.query("update public.transactions set type = 'personal', category_id = null where id = $1", [HOTEL]);

    expect(await save({ trip: IN_MUSEUMS })).toEqual({ ok: true });
    expect(await stored()).toMatchObject({ type: "personal", trip_id: CITY });
  });
});

describe("a trip that can't be chosen", () => {
  const GONE = expect.stringContaining("the trip or trip category you selected no longer exists");

  it.each<[string, RowTrip]>([
    ["deleted trip", { tripId: id("ee"), tripCategoryId: null }],
    ["deleted trip category", { tripId: CITY, tripCategoryId: id("ee") }],
    ["category of another trip", { tripId: CITY, tripCategoryId: LODGING }],
    ["trip of another user", { tripId: tripIds(OTHER).trip, tripCategoryId: null }],
  ])("changes nothing for a %s, with or without a read first", async (_name, trip) => {
    const before = await stored();

    for (const shown of [shownIn(LAKE), undefined]) {
      expect(await editRowAction(HOTEL, { trip, label: "Hotel" }, shown)).toEqual({ ok: false, message: GONE });
      expect(await stored()).toEqual(before);
    }
    expectReports(takeReports().reported, []);
  });

  it("says that a pair is gone too, when that was removed first", async () => {
    await db.exec(`
      update public.transactions set type = 'transfer', category_id = null, category_source = null,
        transfer_pair_id = '${PAIR}' where id = '${HOTEL}';
      ${insertTransaction(OWNER, "partner", {
        id: `'${PARTNER}'`,
        type: "'transfer'",
        transfer_pair_id: `'${PAIR}'`,
      })}`);
    const shown = { type: "transfer", categoryId: null, paired: true, tripId: LAKE } as const;

    const result = await save({ type: "spending", trip: { tripId: id("ee"), tripCategoryId: null } }, shown);

    expect(result).toEqual({ ok: false, message: GONE });
    expect(result).toMatchObject({ message: expect.stringMatching(/^The pair was removed, but .* back in review\./) });
    expect(await stored()).toMatchObject({ type: null, transfer_pair_id: null, trip_id: LAKE });
  });

  it.each<[string, unknown]>([
    ["half of one", { tripId: CITY }],
    ["one that isn't an ID", { tripId: "city", tripCategoryId: null }],
    ["a category with no trip", { tripId: null, tripCategoryId: MUSEUMS }],
  ])("isn't tried for %s", async (_name, trip) => {
    expect(await save({ trip } as RowEdit)).toMatchObject({ ok: false });
    expect(await tripOf()).toEqual([LAKE, LODGING]);
  });
});

describe("a split row", () => {
  const part = (amountMinor: number, trip: RowTrip | null): PartToSave => ({
    storedId: null,
    amountMinor,
    type: "personal",
    categoryId: null,
    name: "",
    trip,
  });

  it("has no trip of its own to change", async () => {
    const parts = [part(-50000, IN_LODGING), part(-10000, IN_LODGING)];
    expect(await saveSplitAction(HOTEL, { parts, shown: null, rowTrip: IN_LODGING })).toEqual({ ok: true });

    for (const shown of [{ ...shownIn(null), type: "split", categoryId: null } as const, undefined]) {
      expect(await editRowAction(HOTEL, { trip: IN_MUSEUMS }, shown)).toMatchObject({
        ok: false,
        message: expect.stringContaining("each part has its own trip"),
      });
    }
    expect(await tripOf()).toEqual([null, null]);
  });

  it("isn't made with the trip the row was in before another tab moved it", async () => {
    await moveTo(IN_MUSEUMS);
    const parts = [part(-50000, IN_LODGING), part(-10000, IN_LODGING)];

    expect(await saveSplitAction(HOTEL, { parts, shown: null, rowTrip: IN_LODGING })).toMatchObject({
      ok: false,
      message: expect.stringContaining("this row's trip has changed"),
    });
    expect(await stored()).toMatchObject({ type: "spending", trip_id: CITY });
  });
});

describe("a reimbursement", () => {
  const shown: ShownRow = { type: null, categoryId: null, paired: false, tripId: null };

  it("is saved with its trip, hidden or not", async () => {
    const edit = { trip: IN_MUSEUMS, hidden: true };

    expect(await saveReimbursementAction(FRIEND, { links: null, edit, shown })).toEqual({ ok: true });
    expect(await stored(FRIEND)).toMatchObject({ type: "reimbursement", hidden: true, trip_id: CITY });
  });

  it("isn't made when its trip has changed since, or is gone", async () => {
    await moveTo(IN_LODGING, FRIEND);
    expect(await saveReimbursementAction(FRIEND, { links: null, edit: { trip: IN_MUSEUMS }, shown })).toEqual(CHANGED);

    const gone = { trip: { tripId: id("ee"), tripCategoryId: null } };
    expect(
      await saveReimbursementAction(FRIEND, { links: [], edit: gone, shown: { ...shown, tripId: LAKE } }),
    ).toMatchObject({ ok: false, message: expect.stringContaining("no longer exists") });
    expect(await stored(FRIEND)).toMatchObject({ type: null, trip_id: LAKE });
  });

  it("keeps the same check once it is one", async () => {
    await saveReimbursementAction(FRIEND, { links: [] });
    await moveTo(IN_LODGING, FRIEND);

    expect(await saveReimbursementAction(FRIEND, { links: null, edit: { trip: IN_MUSEUMS }, shown })).toEqual(CHANGED);
    expect(await tripOf(FRIEND)).toEqual([LAKE, LODGING]);
  });
});

describe("what Edit Row reads as it opens", () => {
  it("is every trip by name, and the row's own, in one round trip", async () => {
    const recorder = recordingClient(databaseClient(db));

    expect(await loadRowTrips(recorder.client, HOTEL, () => undefined)).toEqual({
      choices: [
        { id: CITY, name: "City Trip", categories: [{ id: MUSEUMS, name: "Museums" }] },
        { id: LAKE, name: "Synthetic Trip", categories: [{ id: LODGING, name: "Lodging" }] },
      ],
      trip: IN_LODGING,
    });
    expect(recorder.rounds()).toBe(1);
    expect(await loadRowTrips(app.client, FRIEND, () => undefined)).toMatchObject({ trip: null });
  });

  it("finds nothing of another user's row", async () => {
    expect(await loadRowTrips(app.client, tripIds(OTHER).row, () => undefined)).toBe("missing");
  });
});
