import { describe, expect, it } from "vitest";
import { removalLeavesTrips } from "./partTrips";
import { changeSplitForm, openSplitForm, partsToSave, viewSplitForm, type SplitForm, type SplitFormAction } from "./splitForm";
import { partTripsOf, type TripHolder } from "./storedTrips";

/** Which trip each part of a split shows and saves. Every name and ID is made up. */

const LAKE = "lake";
const CITY = "city";
const NO_TRIP = { trip_id: null, trip_category_id: null };
const IN_FOOD = { trip_id: LAKE, trip_category_id: "food" };
const IN_BEDS = { trip_id: LAKE, trip_category_id: "beds" };
const IN_CITY = { trip_id: CITY, trip_category_id: null };
const food = { tripId: LAKE, tripCategoryId: "food" };
const lake = { tripId: LAKE, tripCategoryId: null };
const city = { tripId: CITY, tripCategoryId: null };

const CHOICES = [
  { id: CITY, name: "City Trip", categories: [] },
  { id: LAKE, name: "Lake Weekend", categories: [{ id: "food", name: "Food" }, { id: "beds", name: "Lodging" }] },
];
const BILL = { id: "bill", postedOn: "2026-12-16", amount: { minor: -3000, currency: "USD" } };

type Fields = typeof NO_TRIP | typeof IN_FOOD | typeof IN_CITY;

const whole = (trip: Fields): TripHolder => ({ type: "spending", parts: [], ...trip });
/** Two parts, "a" and "b", in these trips. */
const split = (...trips: [Fields, Fields]): TripHolder => ({
  type: "split",
  ...NO_TRIP,
  parts: trips.map((trip, position) => ({
    id: ["a", "b"][position],
    position,
    amount_minor: -1500,
    type: "spending",
    category_id: "dining",
    ...trip,
  })),
});

/** The form of the row with its trips read, as `useShopBills` gives them. */
function opened(row: TripHolder): SplitForm {
  const stored =
    row.type === "split"
      ? row.parts.map(({ id, type, category_id, amount_minor }) => ({
          id,
          name: null,
          type,
          categoryId: category_id,
          minor: amount_minor,
        }))
      : null;
  return changeSplitForm(openSplitForm(BILL, stored, ["dining"]), {
    do: "learn",
    history: { rows: [], parts: [] },
    trips: partTripsOf(row, CHOICES),
  });
}

const after = (form: SplitForm, ...actions: SplitFormAction[]) => actions.reduce(changeSplitForm, form);
const shown = (form: SplitForm) => viewSplitForm(form).parts.map(({ trip }) => trip);

describe("the trip a part shows", () => {
  it("is its own, and none for a part in none", () => {
    expect(shown(opened(split(IN_FOOD, NO_TRIP)))).toEqual([food, null]);
  });

  it.each<[string, TripHolder, object | null]>([
    ["the row's own on a first split", whole(IN_FOOD), food],
    ["none when the row is in none", whole(NO_TRIP), null],
    ["the one all parts share", split(IN_FOOD, IN_FOOD), food],
    ["the shared trip alone when their categories differ", split(IN_FOOD, IN_BEDS), lake],
    ["none when their trips differ", split(IN_FOOD, IN_CITY), null],
    ["none when one is in no trip", split(IN_FOOD, NO_TRIP), null],
  ])("is, on a new part, %s", (_name, row, trip) => {
    expect(shown(after(opened(row), { do: "add" })).at(-1)).toEqual(trip);
  });

  it("isn't known before the trips are read", () => {
    expect(shown(openSplitForm(BILL, null, []))).toEqual([null]);
  });
});

describe("the trip a save sends", () => {
  const STORED = split(IN_FOOD, IN_CITY);

  const sent = (form: SplitForm) => partsToSave(form)?.map(({ trip }) => trip);

  it("is the one shown, also for a part nobody touched and for one in no trip", () => {
    expect(sent(opened(STORED))).toEqual([food, city]);
    expect(sent(opened(split(IN_FOOD, NO_TRIP)))).toEqual([food, null]);
  });

  it("is the one shown on a new part too", () => {
    const form = opened(split(IN_FOOD, IN_FOOD));
    const started = after(form, { do: "amount", key: form.parts[1].key, amount: "10.00" }, { do: "addLeft" });
    const ready = after(started, { do: "choice", key: started.parts[2].key, choice: "personal" });

    expect(shown(ready)).toEqual([food, food, food]);
    expect(sent(ready)).toEqual([food, food, food]);
  });

  it("is what the owner chose, or none, and the others stay as shown", () => {
    const form = opened(STORED);
    const [first, second] = form.parts;

    const moved = after(form, { do: "trip", key: second.key, trip: lake });
    expect(shown(moved)).toEqual([food, lake]);
    expect(sent(moved)).toEqual([food, lake]);

    const cleared = after(form, { do: "trip", key: first.key, trip: null });
    expect(shown(cleared)).toEqual([null, city]);
    expect(sent(cleared)).toEqual([null, city]);
  });

  it("is left out until the trips are read, so nothing is sent that wasn't shown", () => {
    const stored = ["a", "b"].map((id) => ({ id, name: null, type: "personal", categoryId: null, minor: -1500 }));
    const unread = partsToSave(openSplitForm(BILL, stored, []));

    expect(unread?.map((part) => "trip" in part)).toEqual([false, false]);
  });

  it("stays while the rest of the part changes", () => {
    const form = opened(STORED);
    const { key } = form.parts[1];
    const changed = after(form, { do: "trip", key, trip: lake }, { do: "name", key, name: "Tickets" }, { do: "choice", key, choice: "personal" });

    expect(shown(changed)[1]).toEqual(lake);
  });
});

it.each<[string, TripHolder, boolean]>([
  ["share a trip", split(IN_FOOD, IN_FOOD), false],
  ["share a trip and not its category", split(IN_FOOD, IN_BEDS), false],
  ["are in no trip", split(NO_TRIP, NO_TRIP), false],
  ["are in different trips", split(IN_FOOD, IN_CITY), true],
  ["are in one trip and in none", split(IN_FOOD, NO_TRIP), true],
])("removing a split whose parts %s leaves a trip: %s", (_name, row, leaves) => {
  expect(removalLeavesTrips(partTripsOf(row, CHOICES))).toBe(leaves);
});
