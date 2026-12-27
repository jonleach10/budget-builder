import { describe, expect, it, vi } from "vitest";
import { expectReports } from "@/features/monitoring/__fixtures__/expectReports";
import { REFUSED, replyingClient } from "@/lib/__fixtures__/replyingClient";
import { removeSplit, saveSplit, type SplitSave } from "./saveSplit";
import type { PartToSave } from "./splitForm";
import { splitStore, type PartToStore, type SplitRow, type SplitStore } from "./splitStore";

/** What a save sends and says. `supabase/tests/saveSplit.test.ts` does it on the real function. */

const id = (last: string) => `11111111-2222-4333-8444-5555555555${last}`;
const [ROW, A, B, DINING, TRIP] = [id("00"), id("0a"), id("0b"), id("d1"), id("e1")];
const [OTHER_TRIP, FOOD] = [id("e2"), id("e3")];
const NO_TRIP = { trip_id: null, trip_category_id: null };

const WHOLE: SplitRow = { type: "spending", amount_minor: -3796, currency: "USD", ...NO_TRIP, parts: [] };
/** Its parts come last one first, as the database may give them. */
const SPLIT: SplitRow = {
  ...WHOLE,
  type: "split",
  parts: [
    { id: B, position: 1, amount_minor: -796, type: "personal", category_id: null, note: null, ...NO_TRIP },
    { id: A, position: 0, amount_minor: -3000, type: "spending", category_id: DINING, note: "Soup", trip_id: TRIP, trip_category_id: null },
  ],
};

const part = (extra: Partial<PartToSave>): PartToSave => ({
  storedId: null,
  amountMinor: -3000,
  type: "spending",
  categoryId: DINING,
  name: "Soup",
  ...extra,
});
const PARTS = [
  part({ storedId: A }),
  part({ storedId: B, amountMinor: -796, type: "personal", categoryId: null, name: "" }),
];

function storeOf(
  row: Awaited<ReturnType<SplitStore["read"]>>,
  outcome: Awaited<ReturnType<SplitStore["set"]>> = "done",
) {
  const sent: (readonly PartToStore[])[] = [];
  const store: SplitStore = {
    read: async () => row,
    set: async (_id, parts) => {
      sent.push(parts);
      return outcome;
    },
  };
  return { store, sent };
}

const NOT_SAVED = { ok: false, message: "The split wasn't saved. Try again." };

describe("saveSplit", () => {
  it("names both trip fields of every part, so the function can't clear one unseen", async () => {
    const { store, sent } = storeOf(SPLIT);
    const parts = [{ ...PARTS[0], name: "Soup and bread" }, PARTS[1]];

    expect(await saveSplit(store, ROW, { parts, shown: [A, B] })).toEqual({ ok: true });
    expect(sent).toEqual([
      [
        { amount_minor: -3000, type: "spending", category_id: DINING, note: "Soup and bread", trip_id: TRIP, trip_category_id: null },
        { amount_minor: -796, type: "personal", category_id: null, note: null, ...NO_TRIP },
      ],
    ]);
  });

  it("sends the chosen trip, and both fields of the part nobody touched, which is in another", async () => {
    const [first, second] = SPLIT.parts;
    const row = { ...SPLIT, parts: [{ ...first, trip_id: OTHER_TRIP, trip_category_id: FOOD }, second] };
    const { store, sent } = storeOf(row);
    const parts = [part({ storedId: A, trip: { tripId: OTHER_TRIP, tripCategoryId: null } }), PARTS[1]];

    expect(await saveSplit(store, ROW, { parts, shown: [A, B] })).toEqual({ ok: true });
    expect(sent[0]).toMatchObject([
      { trip_id: OTHER_TRIP, trip_category_id: null },
      { trip_id: OTHER_TRIP, trip_category_id: FOOD },
    ]);
  });

  it("takes a part out of its trip, and gives a new part the trip chosen for it", async () => {
    const { store, sent } = storeOf(SPLIT);
    const trip = { tripId: OTHER_TRIP, tripCategoryId: FOOD };
    const parts = [part({ storedId: A, trip: null }), part({ amountMinor: -796, trip })];

    expect(await saveSplit(store, ROW, { parts, shown: [A, B] })).toEqual({ ok: true });
    expect(sent[0]).toMatchObject([NO_TRIP, { trip_id: OTHER_TRIP, trip_category_id: FOOD }]);
  });

  it("writes nothing when the row already holds the chosen trip too", async () => {
    const { store, sent } = storeOf(SPLIT);
    const parts = [part({ storedId: A, trip: { tripId: TRIP, tripCategoryId: null } }), PARTS[1]];

    expect(await saveSplit(store, ROW, { parts, shown: null })).toEqual({ ok: true });
    expect(sent).toEqual([]);
  });

  it("writes nothing when the row already holds these parts, whichever split the form opened with", async () => {
    for (const shown of [null, [A, B], [B]]) {
      const { store, sent } = storeOf(SPLIT);

      expect(await saveSplit(store, ROW, { parts: PARTS, shown })).toEqual({ ok: true });
      expect(sent).toEqual([]);
    }
  });

  it.each<[string, SplitRow, readonly string[] | null]>([
    ["was split since", SPLIT, null],
    ["had its split changed since", SPLIT, [A, id("0c")]],
    ["had its split removed since", WHOLE, [A, B]],
  ])("writes nothing when the row %s, and says so", async (_name, row, shown) => {
    const { store, sent } = storeOf(row);
    const parts = [part({ amountMinor: -1000 }), part({ amountMinor: -2796 })];

    expect(await saveSplit(store, ROW, { parts, shown })).toMatchObject({
      ok: false,
      message: expect.stringContaining("has changed since you opened it. Open the row on Transactions to see it."),
    });
    expect(sent).toEqual([]);
  });

  describe("a first split of a row in a trip", () => {
    const IN_FOOD: SplitRow = { ...WHOLE, trip_id: TRIP, trip_category_id: FOOD };
    const food = { tripId: TRIP, tripCategoryId: FOOD };
    const parts = [part({ trip: food }), part({ amountMinor: -796, trip: food })];

    it.each<[string, SplitRow]>([
      ["another trip", { ...IN_FOOD, trip_id: OTHER_TRIP, trip_category_id: null }],
      ["another of its categories", { ...IN_FOOD, trip_category_id: null }],
      ["no trip", WHOLE],
    ])("writes nothing when the row is in %s by now, and says so", async (_name, row) => {
      const { store, sent } = storeOf(row);

      expect(await saveSplit(store, ROW, { parts, shown: null, rowTrip: food })).toMatchObject({
        ok: false,
        message: expect.stringContaining("this row's trip has changed since you opened it"),
      });
      expect(sent).toEqual([]);
    });

    it("saves while the row is where the form read it, in none too, or before it was read", async () => {
      for (const [row, rowTrip] of [[IN_FOOD, food], [WHOLE, null], [IN_FOOD, undefined]] as const) {
        const { store, sent } = storeOf(row);

        expect(await saveSplit(store, ROW, { parts, shown: null, rowTrip })).toEqual({ ok: true });
        expect(sent).toHaveLength(1);
      }
    });
  });

  it.each<[string, PartToSave[]]>([
    ["a cent short", [part({}), part({ amountMinor: -795 })]],
    ["one part", [part({ amountMinor: -3796 })]],
    ["no parts", []],
    ["a part the other way", [part({ amountMinor: -3896 }), part({ amountMinor: 100 })]],
    ["a part of nothing", [part({ amountMinor: -3796 }), part({ amountMinor: 0 })]],
  ])("writes nothing for %s", async (_name, parts) => {
    const { store, sent } = storeOf(WHOLE);

    expect(await saveSplit(store, ROW, { parts, shown: null })).toMatchObject({
      ok: false,
      message: expect.stringContaining("don't add up to the row"),
    });
    expect(sent).toEqual([]);
  });

  it.each<[string, string, unknown]>([
    ["a row that isn't an ID", "row-1", { parts: PARTS, shown: null }],
    ["nothing", ROW, null],
    ["no list of parts", ROW, { parts: "two", shown: null }],
    ["no version", ROW, { parts: PARTS }],
    ["a version that isn't IDs", ROW, { parts: PARTS, shown: ["1"] }],
    ["Spending with no category", ROW, { parts: [part({ categoryId: null }), PARTS[1]], shown: null }],
    ["Personal with a category", ROW, { parts: [part({ type: "personal" }), PARTS[1]], shown: null }],
    ["another type", ROW, { parts: [part({ type: "income" as unknown as "spending" }), PARTS[1]], shown: null }],
    ["half a cent", ROW, { parts: [part({ amountMinor: -0.5 }), PARTS[1]], shown: null }],
    ["a trip with no word on its category", ROW, { parts: [part({ trip: { tripId: TRIP } as PartToSave["trip"] }), PARTS[1]], shown: null }],
    ["a trip that isn't an ID", ROW, { parts: [part({ trip: { tripId: "trip-1", tripCategoryId: null } }), PARTS[1]], shown: null }],
    ["a row's trip that isn't one", ROW, { parts: PARTS, shown: null, rowTrip: "trip-1" }],
    ["one stored part twice", ROW, { parts: [part({ storedId: A }), part({ storedId: A })], shown: null }],
    ["a list without end", ROW, { parts: Array.from({ length: 201 }, () => part({})), shown: null }],
  ])("reads nothing for %s", async (_name, row, save) => {
    const read = vi.fn();
    const store = { read, set: vi.fn() } as unknown as SplitStore;

    expect(await saveSplit(store, row, save as SplitSave)).toEqual(NOT_SAVED);
    expect(read).not.toHaveBeenCalled();
  });

  it("says to try again after a failed read or write, and that a missing row is gone", async () => {
    const save = { parts: [part({}), part({ amountMinor: -796 })], shown: null };

    expect(await saveSplit(storeOf("failed").store, ROW, save)).toEqual(NOT_SAVED);
    expect(await saveSplit(storeOf(WHOLE, "failed").store, ROW, save)).toEqual(NOT_SAVED);
    for (const { store } of [storeOf("missing"), storeOf(WHOLE, "row-gone")]) {
      expect(await saveSplit(store, ROW, save)).toMatchObject({
        message: expect.stringContaining("no longer exists"),
      });
    }
  });
});

describe("removeSplit", () => {
  it("sends no parts, once", async () => {
    const { store, sent } = storeOf(SPLIT);

    expect(await removeSplit(store, ROW, [A, B])).toEqual({ ok: true });
    expect(sent).toEqual([[]]);
    // The row isn't split any more when the same request comes again.
    expect(await removeSplit(storeOf(WHOLE, "failed").store, ROW, [A, B])).toEqual({ ok: true });
  });

  it("says when it can't", async () => {
    const failed = { ok: false, message: "The split wasn't removed. Try again." };

    expect(await removeSplit(storeOf(SPLIT).store, "row-1", [A, B])).toEqual(failed);
    expect(await removeSplit(storeOf("failed").store, ROW, [A, B])).toEqual(failed);
    expect(await removeSplit(storeOf(SPLIT, "failed").store, ROW, [A, B])).toEqual(failed);
    expect(await removeSplit(storeOf(SPLIT).store, ROW, [B, A])).toMatchObject({
      message: expect.stringContaining("has changed since you opened it. Open the row on Transactions to see it."),
    });
  });
});

describe("splitStore", () => {
  const foreignKey = (key: string) =>
    `insert or update on table "transaction_parts" violates foreign key constraint "${key}"`;

  it.each([
    ["This session can't use that row.", "row-gone", []],
    ["That row can't be split.", "row-unfit", []],
    ["That row isn't split.", "not-split", []],
    ["That row has a reimbursement linked.", "paid-back", []],
    ["The parts don't add up to the row.", "doesnt-add-up", []],
    [foreignKey("parts_category_fkey"), "category-gone", []],
    [foreignKey("parts_trip_fkey"), "trip-gone", []],
    [foreignKey("parts_trip_category_fkey"), "trip-gone", []],
    // The app always names both, so these would be its own fault.
    ["A part has to name both its trip and its trip category, or neither.", "trips-changed", ["set-split"]],
    ["The parts differ in trip or trip category, so each one has to name its own.", "trips-changed", ["set-split"]],
    ["anything else about SAMPLE REWE", "failed", ["set-split"]],
  ])("takes %j as %s", async (message, outcome, codes) => {
    const reported: unknown[] = [];
    const client = replyingClient({ data: null, error: { message } });

    expect(await splitStore(client, (failure) => reported.push(failure)).set(ROW, [])).toBe(outcome);
    expectReports(reported, codes);
  });

  it("tells a row that isn't there from a read that failed", async () => {
    const reported: unknown[] = [];
    const read = (client: Parameters<typeof splitStore>[0]) =>
      splitStore(client, (failure) => reported.push(failure)).read(ROW);

    expect(await read(replyingClient({ data: [] }))).toBe("missing");
    expect(await read(replyingClient(REFUSED))).toBe("failed");
    expectReports(reported, ["read-row"]);
  });
});
