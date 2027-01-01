import { describe, expect, it } from "vitest";
import { isRowTrip, isSameTrip, sharedTrip, toRowTrip, toStoredTrip, tripChoices } from "./rowTrip";

const id = (last: number) => `11111111-2222-4333-8444-0000000000${last}`;
const [LAKE, CITY, FOOD, BEDS] = [id(10), id(20), id(11), id(12)];

const food = { tripId: LAKE, tripCategoryId: FOOD };
const beds = { tripId: LAKE, tripCategoryId: BEDS };
const loose = { tripId: LAKE, tripCategoryId: null };
const city = { tripId: CITY, tripCategoryId: null };

describe("a row's trip", () => {
  it.each([food, loose, null])("reads back as it's stored: %j", (trip) => {
    expect(toRowTrip(toStoredTrip(trip))).toEqual(trip);
  });

  it("is always stored with both fields, so none of an old trip is left", () => {
    expect(toStoredTrip(null)).toEqual({ trip_id: null, trip_category_id: null });
    expect(toStoredTrip(city)).toEqual({ trip_id: CITY, trip_category_id: null });
  });

  it("is none for a read that didn't ask for it", () => {
    expect(toRowTrip({})).toBeNull();
  });

  it("is the same only with the same category", () => {
    expect(isSameTrip(food, { ...food })).toBe(true);
    expect(isSameTrip(null, null)).toBe(true);
    expect(isSameTrip(food, beds)).toBe(false);
    expect(isSameTrip(loose, null)).toBe(false);
  });
});

describe("isRowTrip", () => {
  it.each([null, food, loose])("takes %j", (trip) => {
    expect(isRowTrip(trip)).toBe(true);
  });

  it.each([undefined, "trip", {}, { tripId: LAKE }, { tripId: "trip-1", tripCategoryId: null }, { tripId: null, tripCategoryId: FOOD }])(
    "refuses %j, which names only one of the two or no stored ID",
    (trip) => {
      expect(isRowTrip(trip)).toBe(false);
    },
  );
});

describe("sharedTrip", () => {
  it.each([
    ["the same trip and category", [food, food], food],
    ["the same trip, other categories", [food, beds], loose],
    ["the same trip, one with no category", [food, loose], loose],
    ["other trips", [food, city], null],
    ["one of them in no trip", [food, null], null],
    ["the first of them in no trip", [null, food], null],
    ["none", [], null],
  ])("of parts in %s", (_name, trips, shared) => {
    expect(sharedTrip(trips)).toEqual(shared);
  });
});

describe("the trips to choose from", () => {
  const category = (categoryId: string, name: string, position: number) => ({
    id: categoryId,
    tripId: LAKE,
    name,
    position,
    plannedMinor: null,
  });
  const choices = tripChoices(
    [
      { id: LAKE, name: "Lake Weekend" },
      { id: CITY, name: "City Trip" },
    ],
    [category(BEDS, "Lodging", 1), category(FOOD, "Food", 0)],
  );

  it("go by name, each with its own categories in their order", () => {
    expect(choices).toEqual([
      { id: CITY, name: "City Trip", categories: [] },
      { id: LAKE, name: "Lake Weekend", categories: [{ id: FOOD, name: "Food" }, { id: BEDS, name: "Lodging" }] },
    ]);
  });
});
