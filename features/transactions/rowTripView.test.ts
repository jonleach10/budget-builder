import { describe, expect, it } from "vitest";
import type { RowTrip, RowTrips } from "@/features/trips/rowTrip";
import { rowTripView } from "./rowTripView";

/** What Trip and Trip Category show in Edit Row. Every name and ID is made up. */

const FOOD: RowTrip = { tripId: "lake", tripCategoryId: "food" };
const CITY: RowTrip = { tripId: "city", tripCategoryId: null };

const trips = (trip: RowTrip | null): RowTrips => ({
  choices: [
    { id: "city", name: "City Trip", categories: [] },
    { id: "lake", name: "Lake Weekend", categories: [{ id: "food", name: "Food" }, { id: "beds", name: "Lodging" }] },
  ],
  trip,
});

const texts = (options: readonly { text: string }[]) => options.map(({ text }) => text);

describe("Trip and Trip Category", () => {
  it("offer every trip, and the categories of the one chosen", () => {
    const { trip, category } = rowTripView(trips(FOOD), { type: "spending" });

    expect(trip).toMatchObject({ value: "lake", disabled: false, hint: null });
    expect(texts(trip.options)).toEqual(["No Trip", "City Trip", "Lake Weekend"]);
    expect(category).toMatchObject({ value: "food", disabled: false, hint: null });
    expect(texts(category.options)).toEqual(["No Trip Category", "Food", "Lodging"]);
  });

  it("show what the owner chose over what's stored, none too", () => {
    expect(rowTripView(trips(null), { type: "spending", trip: FOOD })).toMatchObject({
      trip: { value: "lake" },
      category: { value: "food" },
    });
    expect(rowTripView(trips(FOOD), { type: "spending", trip: null }).trip.value).toBe("");
  });

  it.each<[string, RowTrip | null, string]>([
    ["no trip", null, "Select a trip first."],
    ["a trip with none", CITY, "This trip has no trip categories."],
  ])("offer no category in %s, and say why", (_name, trip, hint) => {
    expect(rowTripView(trips(trip), { type: "spending" }).category).toMatchObject({
      value: "",
      disabled: true,
      hint,
    });
  });

  it.each<[string, RowTrip | null, Parameters<typeof rowTripView>[1], string | null]>([
    ["another trip", FOOD, { type: "spending", trip: CITY }, "Saving moves this row out of Lake Weekend."],
    ["no trip", FOOD, { type: "spending", trip: null }, "Saving moves this row out of Lake Weekend."],
    ["another trip, on a type that doesn't count", FOOD, { type: "personal", trip: CITY }, "Saving moves this row out of Lake Weekend."],
    ["another category of the same trip", FOOD, { type: "spending", trip: { ...FOOD, tripCategoryId: null } }, null],
    ["a first trip", null, { type: "spending", trip: CITY }, null],
    ["a trip on a type that doesn't count", null, { type: "income", trip: CITY }, "Only Spending rows count in a trip's total."],
    ["nothing, in no trip, on a type that doesn't count", null, { type: "income" }, null],
  ])("say what choosing %s does", (_name, stored, form, hint) => {
    expect(rowTripView(trips(stored), form).trip.hint).toBe(hint);
  });

  it("say it so it's true either way once the form has sent another trip, because the row may have left", () => {
    const sent = { ...trips(FOOD), mayHaveLeft: true };

    const either = "If this row is still in Lake Weekend, saving moves it out.";
    expect(rowTripView(sent, { type: "spending", trip: CITY }).trip.hint).toBe(either);
    expect(rowTripView(sent, { type: "personal", trip: null }).trip.hint).toBe(either);
    expect(rowTripView(sent, { type: "spending", trip: { ...FOOD, tripCategoryId: null } }).trip.hint).toBeNull();
  });

  it("can't be used until the trips are read, when they can't be, or without any", () => {
    const unread = rowTripView("loading", { type: "spending" });
    const failed = rowTripView("failed", { type: "spending" });
    const none = rowTripView({ choices: [], trip: null }, { type: "spending" });

    for (const { trip, category } of [unread, failed, none]) {
      expect([trip.disabled, category.disabled]).toEqual([true, true]);
      // Nothing that looks like the row's trip, so an empty menu can't be taken for one.
      expect([trip.value, category.value]).toEqual(["", ""]);
    }
    expect(texts(unread.trip.options)).toEqual(["Loading trips..."]);
    expect(texts(failed.trip.options)).toEqual(["-"]);
    expect(failed.trip.hint).toMatch(/^Trips can't be loaded, so this row keeps its trip\. To change it, /);
    expect(none.trip.hint).toBe("Create a trip on Trips first.");
  });
});
