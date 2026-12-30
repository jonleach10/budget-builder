import { describe, expect, it } from "vitest";
import type { RowsForTrip } from "./bulkTrip";
import { bulkTripView } from "./bulkTripView";
import type { RowTrip } from "./rowTrip";

/** What the dialog shows for rows a, b and c. Every name, ID and amount is made up. */

const LAKE: RowTrip = { tripId: "lake", tripCategoryId: null };
const FOOD: RowTrip = { tripId: "lake", tripCategoryId: "food" };
const BEDS: RowTrip = { tripId: "lake", tripCategoryId: "beds" };
const CITY: RowTrip = { tripId: "city", tripCategoryId: null };

const SELECTED = ["a", "b", "c"];

function read(trips: readonly (RowTrip | null)[], extra: Partial<RowsForTrip> = {}): RowsForTrip {
  return {
    choices: [
      { id: "city", name: "City Trip", categories: [] },
      { id: "lake", name: "Lake Weekend", categories: [{ id: "food", name: "Food" }, { id: "beds", name: "Lodging" }] },
    ],
    rows: trips.map((trip, index) => ({ id: SELECTED[index], trip })),
    counted: { minor: 15160, rows: trips.length },
    ...extra,
  };
}

const texts = (options: readonly { text: string }[]) => options.map(({ text }) => text);

describe("the trip to add rows to", () => {
  it("starts with none, and has to be selected before adding", () => {
    const { fields, canAdd } = bulkTripView(SELECTED, read([null, null, null]), null);

    expect(fields.trip).toMatchObject({ value: "", disabled: false });
    expect(texts(fields.trip.options)).toEqual(["Select a Trip", "City Trip", "Lake Weekend"]);
    expect(fields.category).toMatchObject({ disabled: true, hint: "Select a trip first." });
    expect(canAdd).toBe(false);
  });

  it("opens its own categories, starting at No Trip Category", () => {
    const { fields, canAdd } = bulkTripView(SELECTED, read([null, null, null]), LAKE);

    expect(fields.category).toMatchObject({
      value: "",
      disabled: false,
      hint: "All 3 rows get the trip category you select.",
    });
    expect(texts(fields.category.options)).toEqual(["No Trip Category", "Food", "Lodging"]);
    expect(canAdd).toBe(true);
    expect(bulkTripView(["a"], read([null]), LAKE).fields.category.hint).toBeNull();
    expect(bulkTripView(SELECTED, read([null, null, null]), CITY).fields.category).toMatchObject({
      disabled: true,
      hint: "This trip has no trip categories.",
    });
  });

  it("can't be selected until the trips are read, or without any", () => {
    const unread = bulkTripView(SELECTED, null, null);
    expect(texts(unread.fields.trip.options)).toEqual(["Loading trips..."]);
    expect(unread).toMatchObject({ canAdd: false, total: null, notes: [] });

    const none = bulkTripView(SELECTED, read([null, null, null], { choices: [] }), null);
    expect(none.fields.trip).toMatchObject({ disabled: true, hint: "Create a trip on Trips first." });
    expect(none.canAdd).toBe(false);
  });
});

describe("rows that are in a trip already", () => {
  it("say which one, before a trip is selected too", () => {
    const { rowNotes, notes } = bulkTripView(SELECTED, read([FOOD, null, CITY]), null);

    expect([...rowNotes]).toEqual([
      ["a", "Now in Lake Weekend"],
      ["c", "Now in City Trip"],
    ]);
    expect(notes).toEqual([]);
  });

  it("are counted when adding moves them out of another", () => {
    expect(bulkTripView(SELECTED, read([FOOD, null, CITY]), CITY).notes).toEqual([
      "1 row is in another trip. Adding moves it to City Trip.",
      "1 row is already in City Trip, so it stays as it is.",
    ]);
  });

  it("keep their trip category when none is selected, and change it when one is", () => {
    const rows = read([FOOD, BEDS, LAKE]);

    expect(bulkTripView(SELECTED, rows, LAKE).notes).toEqual([
      "3 rows are already in Lake Weekend, so they stay as they are.",
    ]);
    expect(bulkTripView(SELECTED, rows, FOOD).notes).toEqual([
      "2 rows are already in Lake Weekend. Adding changes their trip category to Food.",
      "1 row is already in Lake Weekend, so it stays as it is.",
    ]);
  });
});

describe("what the trip will count", () => {
  it("is shown in dollars, and says how many rows aren't in it", () => {
    expect(bulkTripView(SELECTED, read([null, null, null]), null).total).toEqual({
      counted: "$151.60",
      notCounted: null,
    });
    const some = read([null, null, null], { counted: { minor: 5840, rows: 1 } });
    expect(bulkTripView(SELECTED, some, null).total).toMatchObject({
      counted: "$58.40",
      notCounted: expect.stringMatching(/^2 rows won't be in the trip's total\./),
    });
  });

  it("leaves out a row that can't be added any more, which says so", () => {
    const { rowNotes, notes, canAdd } = bulkTripView(SELECTED, read([null, null]), LAKE);

    expect([...rowNotes]).toEqual([["c", "Can't be added"]]);
    expect(notes).toEqual([expect.stringMatching(/^1 row can't be added, /)]);
    expect(canAdd).toBe(true);
    expect(bulkTripView(SELECTED, read([]), LAKE)).toMatchObject({ canAdd: false, total: null });
  });
});
