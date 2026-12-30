import { describe, expect, it } from "vitest";
import { ROW_LIMIT, type RowInTrip } from "./bulkTrip";
import type { BulkTripStore, RowNow } from "./bulkTripStore";
import type { RowTrip } from "./rowTrip";
import { addRowsToTrip } from "./saveBulkTrip";

/** What supabase/tests/tripBulk.test.ts can't make the real tables do: fail part way. */

const id = (last: number) => `11111111-2222-4333-8444-0000000000${last}`;
const [CITY, LAKE, FOOD] = [id(90), id(91), id(92)];
const IN_CITY: RowTrip = { tripId: CITY, tripCategoryId: null };
const [A, B, C, D] = [id(10), id(11), id(12), id(13)];

const inNone = (...ids: string[]): RowInTrip[] => ids.map((row) => ({ id: row, trip: null }));
const stored = (row: string, trip: string | null): RowNow => ({
  id: row,
  type: "spending",
  trip_id: trip,
  trip_category_id: null,
});

type Write = Awaited<ReturnType<BulkTripStore["add"]>>;

/** Answers each write in turn, "all" for every row it's sent, and writes down what it was sent. */
function fakeStore(writes: readonly (Write | "all")[], now: RowNow[] | null = []) {
  const sent: [from: string | null, ids: readonly string[]][] = [];
  const store: BulkTripStore = {
    async add(ids, from) {
      const write = writes[sent.length];
      sent.push([from, ids]);
      return write === "all" ? [...ids] : write;
    },
    read: async () => now,
  };
  return { store, sent };
}

describe("adding rows to a trip", () => {
  it("sends the rows of each trip they were shown in by themselves, a batch at a time", async () => {
    const { store, sent } = fakeStore(["all", "all", "all"]);
    const rows = [...inNone(A, B), { id: C, trip: { tripId: LAKE, tripCategoryId: FOOD } }, ...inNone(D)];

    expect(await addRowsToTrip(store, rows, IN_CITY, 2)).toMatchObject({ ok: true, added: 4 });
    expect(sent).toEqual([
      [null, [A, B]],
      [null, [D]],
      [LAKE, [C]],
    ]);
  });

  it("sends a row once, however often it's named", async () => {
    const { store, sent } = fakeStore(["all"]);

    expect(await addRowsToTrip(store, inNone(A, A), IN_CITY)).toMatchObject({ ok: true, added: 1 });
    expect(sent).toEqual([[null, [A]]]);
  });

  it("says how many were added when a later batch fails, so it can be sent again", async () => {
    const { store, sent } = fakeStore(["all", "failed", "all"]);

    expect(await addRowsToTrip(store, inNone(A, B, C), IN_CITY, 1)).toEqual({
      ok: false,
      message: "1 of 3 rows were saved. Try again to save the rest.",
    });
    expect(sent).toHaveLength(2);
    expect(await addRowsToTrip(fakeStore(["failed"]).store, inNone(A), IN_CITY)).toEqual({
      ok: false,
      message: "These rows weren't saved. Try again.",
    });
  });

  it("doesn't say that every row was refused when the trip went away part way", async () => {
    const { store } = fakeStore(["all", "trip-gone"]);

    expect(await addRowsToTrip(store, inNone(A, B), IN_CITY, 1)).toMatchObject({
      ok: false,
      message: expect.stringMatching(/^Some rows weren't saved, because the trip or trip category you selected no longer exists\./),
    });
  });

  it("doesn't guess where a row is when that can't be read", async () => {
    const { store } = fakeStore([[A]], null);

    expect(await addRowsToTrip(store, inNone(A, B), IN_CITY)).toEqual({
      ok: false,
      message:
        "1 of 2 rows were saved. The others can't be checked, and may be in the trip already. Try again.",
    });
  });

  it("doesn't say that none was saved when a save sent again can't be checked", async () => {
    expect(await addRowsToTrip(fakeStore([[]], null).store, inNone(A, B), IN_CITY)).toEqual({
      ok: false,
      message: "These rows can't be checked, and may be in the trip already. Try again.",
    });
  });

  it("only says to open the dialog again when a row can still be selected", async () => {
    const split = { ...stored(A, null), type: "split" };
    const messageFor = async (now: RowNow[]) => {
      const result = await addRowsToTrip(fakeStore([[]], now).store, inNone(A), IN_CITY);
      return result.ok ? "" : result.message;
    };

    expect(await messageFor([split])).toBe("1 row wasn't added, because it's split and each part has its own trip.");
    expect(await messageFor([])).toBe("1 row wasn't added, because it no longer exists.");
    expect(await messageFor([stored(A, LAKE)])).toMatch(/ Close this, then open it again\.$/);
  });

  it("writes nothing for rows that are there already, and checks that they still are", async () => {
    const rows = [{ id: A, trip: { tripId: CITY, tripCategoryId: FOOD } }, { id: B, trip: IN_CITY }];
    const { store, sent } = fakeStore([], [stored(A, CITY), stored(B, null)]);

    expect(await addRowsToTrip(store, rows, IN_CITY)).toEqual({
      ok: true,
      added: 0,
      changed: 0,
      already: 1,
      moved: 1,
      split: 0,
      missing: 0,
    });
    expect(sent).toEqual([]);
  });

  it.each<[string, unknown, unknown]>([
    ["no rows", [], IN_CITY],
    ["no list", "rows", IN_CITY],
    ["a row that isn't one", [null], IN_CITY],
    ["an ID that isn't one", inNone("SAMPLE"), IN_CITY],
    ["half of a row's trip", [{ id: A, trip: { tripId: LAKE } }], IN_CITY],
    ["no trip, which would take the rows out of theirs", inNone(A), null],
    ["a trip that isn't one", inNone(A), { tripId: "SAMPLE", tripCategoryId: null }],
    ["too many rows", Array.from({ length: ROW_LIMIT + 1 }, () => inNone(A)[0]), IN_CITY],
  ])("isn't tried for %s", async (_name, rows, trip) => {
    const { store, sent } = fakeStore([]);

    expect(await addRowsToTrip(store, rows as RowInTrip[], trip as RowTrip)).toMatchObject({ ok: false });
    expect(sent).toEqual([]);
  });
});
