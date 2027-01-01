import { beforeAll, describe, expect, it, vi } from "vitest";
import { isStoredId } from "@/features/import/storedTransactions";
import {
  addTripCategory,
  createTrip,
  deleteTrip,
  deleteTripCategory,
  orderTripCategories,
  renameTrip,
  renameTripCategory,
  savePlannedAmounts,
} from "./tripChanges";
import type { TripCategoryRecord } from "./tripsList";
import type { TripStore } from "./tripStore";

const id = (last: number) => `11111111-2222-4333-8444-0000000000${last}`;
const [LAKE, MARKET, GONE] = [id(10), id(20), id(99)];
/** The tab's key, which goes with every new trip's name until one is made and answered. */
const KEY = id(30);
const [FLIGHTS, FOOD] = [id(11), id(12)];

const category = (categoryId: string, name: string, position: number): TripCategoryRecord => ({
  id: categoryId,
  tripId: LAKE,
  name,
  position,
  plannedMinor: null,
});
const CATEGORIES = [category(FLIGHTS, "Flights", 0), category(FOOD, "Food", 4)];

function fakeStore(changes: Partial<TripStore> = {}) {
  const store = {
    trips: vi.fn<TripStore["trips"]>(async () => [
      { id: LAKE, name: "Lake Weekend" },
      { id: MARKET, name: "Winter Market" },
    ]),
    categories: vi.fn<TripStore["categories"]>(async () => CATEGORIES),
    transactionsIn: vi.fn<TripStore["transactionsIn"]>(async () => 12),
    addTrip: vi.fn<TripStore["addTrip"]>(async () => "done"),
    renameTrip: vi.fn<TripStore["renameTrip"]>(async () => "done"),
    removeTrip: vi.fn<TripStore["removeTrip"]>(async () => "done"),
    addCategory: vi.fn<TripStore["addCategory"]>(async () => "done"),
    updateCategory: vi.fn<TripStore["updateCategory"]>(async () => "done"),
    removeCategory: vi.fn<TripStore["removeCategory"]>(async () => "done"),
  };
  // What a test gives in place of one is only called, never looked into.
  return { ...store, ...changes } as typeof store;
}

const refused = (message: string) => ({ ok: false, message: expect.stringContaining(message) });

describe("creating a trip", () => {
  /** The ID a name's trip gets with the key. */
  async function idOf(name: string, key = KEY): Promise<string> {
    const created = await createTrip(fakeStore({ trips: async () => [] }), key, name);
    if (!created.ok) throw new Error(created.message);
    return created.tripId;
  }
  let NEW: string;
  beforeAll(async () => {
    NEW = await idOf("Ski Week");
  });

  it("stores the trimmed name, and gives the new trip's ID", async () => {
    const store = fakeStore();

    expect(await createTrip(store, KEY, "  Ski Week ")).toEqual({ ok: true, tripId: NEW });
    expect(store.addTrip).toHaveBeenCalledWith(NEW, "Ski Week");
  });

  it("gives each name and each tab an ID of its own, that a trip can have", async () => {
    const ids = [NEW, await idOf("Beach Week"), await idOf("Ski Week", id(40))];

    expect(new Set([KEY, ...ids]).size).toBe(4);
    expect(ids.every(isStoredId)).toBe(true);
  });

  it("finds each of two trips whose replies were both lost", async () => {
    const made = [
      { id: NEW, name: "Ski Week" },
      { id: await idOf("Beach Week"), name: "Beach Week" },
    ];

    for (const trip of made) {
      const store = fakeStore({ trips: async () => made });
      expect(await createTrip(store, KEY, trip.name)).toEqual({ ok: true, tripId: trip.id });
      expect(store.addTrip).not.toHaveBeenCalled();
    }
  });

  it("refuses the name of a trip another tab made", async () => {
    const other = { id: await idOf("Ski Week", id(40)), name: "Ski Week" };
    const store = fakeStore({ trips: async () => [other] });

    expect(await createTrip(store, KEY, "Ski Week")).toEqual(refused("A trip with this name already exists."));
    expect(store.addTrip).not.toHaveBeenCalled();
  });

  it.each([
    ["no name", " ", "Enter a trip name."],
    ["a name that only differs by case and spaces", "lake  weekend", "A trip with this name already exists. Enter a different name."],
  ])("refuses %s without writing", async (_name, name, message) => {
    const store = fakeStore();

    expect(await createTrip(store, KEY, name)).toEqual({ ok: false, message });
    expect(store.addTrip).not.toHaveBeenCalled();
  });

  it("gives the same message when the database catches the name", async () => {
    const store = fakeStore({ addTrip: async () => "duplicate" });

    expect(await createTrip(store, KEY, "Ski Week")).toEqual(refused("A trip with this name already exists."));
  });

  it("gives the trip it made already when it's sent again after a lost reply", async () => {
    const made = [{ id: NEW, name: "Ski Week" }];
    const store = fakeStore({ trips: async () => made });

    expect(await createTrip(store, KEY, "Ski Week")).toEqual({ ok: true, tripId: NEW });
    expect(store.addTrip).not.toHaveBeenCalled();
  });

  it("gives it too when the first try is stored while the second is on its way", async () => {
    const reads = [[], [{ id: NEW, name: "Ski Week" }]];
    const store = fakeStore({ trips: async () => reads.shift() ?? null, addTrip: async () => "duplicate" });

    expect(await createTrip(store, KEY, "Ski Week")).toEqual({ ok: true, tripId: NEW });
  });

  it("gives it when only the case was changed before it was sent again", async () => {
    const store = fakeStore({ trips: async () => [{ id: NEW, name: "Ski Week" }] });

    expect(await createTrip(store, KEY, "ski week")).toEqual({ ok: true, tripId: NEW });
  });

  it("makes another trip when the one it made has been renamed since", async () => {
    const store = fakeStore({ trips: async () => [{ id: NEW, name: "Alps" }] });

    const created = await createTrip(store, KEY, "Ski Week");

    const [stored] = store.addTrip.mock.calls;
    expect(stored).toEqual([expect.not.stringContaining(NEW), "Ski Week"]);
    expect(isStoredId(stored[0])).toBe(true);
    expect(created).toEqual({ ok: true, tripId: stored[0] });

    // That reply can be lost too, and then the second one is there as well.
    const both = [{ id: NEW, name: "Alps" }, { id: stored[0], name: "Ski Week" }];
    expect(await createTrip(fakeStore({ trips: async () => both }), KEY, "Ski Week")).toEqual(created);
  });

  it("takes another ID when the first one is another user's trip", async () => {
    const store = fakeStore({ trips: async () => [], addTrip: vi.fn(async (id) => (id === NEW ? "duplicate" : "done")) });

    const created = await createTrip(store, KEY, "Ski Week");

    const [, second] = store.addTrip.mock.calls;
    expect(second).toEqual([expect.not.stringContaining(NEW), "Ski Week"]);
    expect(created).toEqual({ ok: true, tripId: second[0] });
  });

  it("still refuses a name that another trip has", async () => {
    const store = fakeStore({ trips: async () => [{ id: LAKE, name: "Ski Week" }] });

    expect(await createTrip(store, KEY, "Ski Week")).toEqual(refused("A trip with this name already exists."));
    expect(store.addTrip).not.toHaveBeenCalled();
  });

  it("refuses a key that isn't an ID", async () => {
    const store = fakeStore();

    expect(await createTrip(store, "lake", "Ski Week")).toEqual(refused("The trip wasn't saved."));
    expect(store.trips).not.toHaveBeenCalled();
  });

  it("says so when it fails, or the trips can't be read", async () => {
    const failure = { ok: false, message: "The trip wasn't saved. Try again." };

    expect(await createTrip(fakeStore({ addTrip: async () => "failed" }), KEY, "Ski Week")).toEqual(failure);
    expect(await createTrip(fakeStore({ trips: async () => null }), KEY, "Ski Week")).toEqual(failure);
  });
});

describe("renaming a trip", () => {
  it("can change only the case of its own name", async () => {
    const store = fakeStore();

    expect(await renameTrip(store, LAKE, "LAKE WEEKEND")).toEqual({ ok: true });
    expect(store.renameTrip).toHaveBeenCalledWith(LAKE, "LAKE WEEKEND");
  });

  it("refuses another trip's name, and says when the trip is gone", async () => {
    expect(await renameTrip(fakeStore(), LAKE, "Winter Market")).toEqual(refused("already exists"));
    expect(await renameTrip(fakeStore(), GONE, "Ski Week")).toEqual(refused("This trip no longer exists."));
  });
});

describe("deleting a trip", () => {
  it("goes ahead when as many transactions are in it as the question said", async () => {
    const store = fakeStore();

    expect(await deleteTrip(store, LAKE, 12)).toEqual({ ok: true });
    expect(store.transactionsIn).toHaveBeenCalledWith({ tripId: LAKE });
    expect(store.removeTrip).toHaveBeenCalledWith(LAKE);
  });

  it("deletes nothing when another tab changed what's in it", async () => {
    const store = fakeStore();

    expect(await deleteTrip(store, LAKE, 11)).toEqual(
      refused("Nothing was deleted, because the number of transactions in this trip has changed."),
    );
    expect(store.removeTrip).not.toHaveBeenCalled();
  });

  it("is done when it's gone already, as after a lost reply", async () => {
    const store = fakeStore({ transactionsIn: async () => 0 });

    expect(await deleteTrip(store, GONE, 12)).toEqual({ ok: true });
    expect(store.removeTrip).not.toHaveBeenCalled();
  });

  it.each<[string, Partial<TripStore>]>([
    ["the trips can't be read", { trips: async () => null }],
    ["the transactions can't be counted", { transactionsIn: async () => null }],
    ["the delete fails", { removeTrip: async () => "failed" }],
  ])("says so when %s", async (_name, changes) => {
    expect(await deleteTrip(fakeStore(changes), LAKE, 12)).toEqual({
      ok: false,
      message: "The trip wasn't deleted. Try again.",
    });
  });
});

describe("adding a trip category", () => {
  it.each([
    ["", null],
    ["0", 0],
    ["1,250.50", 125050],
  ])("puts it last, with a planned amount of %j", async (planned, plannedMinor) => {
    const store = fakeStore();

    expect(await addTripCategory(store, LAKE, { name: " Activities ", planned })).toEqual({ ok: true });
    expect(store.addCategory).toHaveBeenCalledWith({
      tripId: LAKE,
      name: "Activities",
      position: 5,
      plannedMinor,
    });
  });

  it.each([
    ["no name", { name: "", planned: "" }, "name", "Enter a trip category name."],
    ["a name it has", { name: "food", planned: "" }, "name", "A trip category with this name already exists. Enter a different name."],
    ["an amount that isn't one", { name: "Activities", planned: "twelve" }, "planned", "Enter an amount such as 450.00."],
    ["an amount below zero", { name: "Activities", planned: "-5" }, "planned", "Enter an amount of 0.00 or more."],
  ])("refuses %s without writing, and says which field", async (_name, typed, field, message) => {
    const store = fakeStore();

    expect(await addTripCategory(store, LAKE, typed)).toEqual({ ok: false, message, field });
    expect(store.addCategory).not.toHaveBeenCalled();
  });

  it("names the field when the database catches the name, and none when the write fails", async () => {
    const typed = { name: "Activities", planned: "" };
    const add = (write: "duplicate" | "failed") =>
      addTripCategory(fakeStore({ addCategory: async () => write }), LAKE, typed);

    expect(await add("duplicate")).toEqual({ ...refused("already exists"), field: "name" });
    expect(await add("failed")).toEqual({
      ok: false,
      message: "The trip category wasn't saved. Try again.",
    });
  });

  it("says when the trip is gone", async () => {
    const store = fakeStore({ addCategory: async () => "missing" });

    expect(await addTripCategory(store, LAKE, { name: "Activities", planned: "" })).toEqual(
      refused("This trip no longer exists."),
    );
  });
});

describe("renaming a trip category", () => {
  it("stores the name, and refuses one the trip has", async () => {
    const store = fakeStore();

    expect(await renameTripCategory(store, LAKE, { id: FOOD, name: "Meals" })).toEqual({ ok: true });
    expect(store.updateCategory).toHaveBeenCalledWith(FOOD, { name: "Meals" });
    expect(await renameTripCategory(store, LAKE, { id: FOOD, name: "flights" })).toEqual(
      refused("A trip category with this name already exists."),
    );
    expect(await renameTripCategory(store, LAKE, { id: GONE, name: "Meals" })).toEqual(
      refused("This trip category no longer exists."),
    );
  });
});

describe("ordering trip categories", () => {
  it("numbers the whole list, so sending it twice moves nothing twice", async () => {
    let stored = CATEGORIES;
    const store = fakeStore({
      categories: async () => stored,
      updateCategory: vi.fn<TripStore["updateCategory"]>(async (categoryId, { position = 0 }) => {
        stored = stored.map((one) => (one.id === categoryId ? { ...one, position } : one));
        return "done";
      }),
    });

    const save = () => orderTripCategories(store, LAKE, [FOOD, FLIGHTS]);
    expect(await save()).toEqual({ ok: true });
    expect(await save()).toEqual({ ok: true });
    expect(store.updateCategory.mock.calls).toEqual([
      [FOOD, { position: 0 }],
      [FLIGHTS, { position: 1 }],
    ]);
  });

  it("puts one the screen didn't have last, and ignores one that's gone", async () => {
    const added = category(id(13), "Activities", 1);
    const store = fakeStore({ categories: async () => [...CATEGORIES, added] });

    await orderTripCategories(store, LAKE, [GONE, FOOD, FLIGHTS]);

    expect(store.updateCategory.mock.calls).toEqual([
      [FOOD, { position: 0 }],
      [FLIGHTS, { position: 1 }],
      [added.id, { position: 2 }],
    ]);
  });

  it.each([
    [["failed", "failed"], "The new order wasn't saved. Try again."],
    [["done", "failed"], "Only part of the new order was saved. Try again."],
  ] as const)("says how much was stored when the writes are %j", async (writes, message) => {
    const store = fakeStore();
    for (const write of writes) store.updateCategory.mockResolvedValueOnce(write);

    expect(await orderTripCategories(store, LAKE, [FOOD, FLIGHTS])).toEqual({ ok: false, message });
  });
});

describe("deleting a trip category", () => {
  const target = { id: FOOD, shownTransactions: 12, shownPlannedMinor: null };

  it("counts its rows in that category alone, then deletes it", async () => {
    const store = fakeStore();

    expect(await deleteTripCategory(store, LAKE, target)).toEqual({
      ok: true,
      notice: "Trip category deleted.",
    });
    expect(store.transactionsIn).toHaveBeenCalledWith({ tripId: LAKE, tripCategoryId: FOOD });
    expect(store.removeCategory).toHaveBeenCalledWith(FOOD);
  });

  it("deletes nothing when rows were added since, as one shown with none has no question", async () => {
    const store = fakeStore();

    expect(await deleteTripCategory(store, LAKE, { ...target, shownTransactions: 0 })).toEqual(
      refused("Nothing was deleted, because the number of transactions in this trip category has changed."),
    );
    expect(store.removeCategory).not.toHaveBeenCalled();
  });

  it.each([
    ["was given a plan", null, 15000],
    ["was given a plan of zero", null, 0],
    ["had its plan changed", 20000, 15000],
    ["had its plan cleared", 20000, null],
  ])("deletes nothing when it %s since", async (_name, shownPlannedMinor, plannedMinor) => {
    const store = fakeStore({ categories: async () => [{ ...CATEGORIES[1], plannedMinor }] });

    expect(await deleteTripCategory(store, LAKE, { ...target, shownPlannedMinor })).toEqual(
      refused("Nothing was deleted, because this trip category's planned amount has changed."),
    );
    expect(store.removeCategory).not.toHaveBeenCalled();
  });

  it("is done when it's gone already, as after a lost reply", async () => {
    const store = fakeStore({ transactionsIn: async () => 0, categories: async () => [CATEGORIES[0]] });

    expect(await deleteTripCategory(store, LAKE, target)).toMatchObject({ ok: true });
    expect(store.removeCategory).not.toHaveBeenCalled();
  });
});

describe("saving planned amounts", () => {
  it("stores each amount that was typed, and a cleared one as no plan", async () => {
    const store = fakeStore();

    expect(await savePlannedAmounts(store, LAKE, { [FLIGHTS]: "700", [FOOD]: " " })).toEqual({
      ok: true,
      notice: "Planned amounts saved.",
    });
    expect(store.updateCategory.mock.calls).toEqual([
      [FLIGHTS, { plannedMinor: 70000 }],
      [FOOD, { plannedMinor: null }],
    ]);
  });

  it("stores none of them when one isn't an amount", async () => {
    const store = fakeStore();

    expect(await savePlannedAmounts(store, LAKE, { [FLIGHTS]: "700", [FOOD]: "12,5" })).toEqual(
      refused("Correct the highlighted amounts and try again."),
    );
    expect(store.updateCategory).not.toHaveBeenCalled();
  });

  it.each([
    [["failed", "failed"], "The planned amounts weren't saved. Try again."],
    [["done", "failed"], "Some planned amounts weren't saved. Try again."],
    [["done", "missing"], "A trip category was deleted since this page loaded, so its planned amount wasn't saved. The others were."],
    [["missing", "missing"], "A trip category was deleted since this page loaded, so its planned amount wasn't saved."],
  ] as const)("says what was stored when the writes are %j", async (writes, message) => {
    const store = fakeStore();
    for (const write of writes) store.updateCategory.mockResolvedValueOnce(write);

    expect(await savePlannedAmounts(store, LAKE, { [FLIGHTS]: "700", [FOOD]: "200" })).toEqual({
      ok: false,
      message,
    });
  });
});

it.each<[string, (store: TripStore) => Promise<{ ok: boolean }>]>([
  ["a name that isn't text", (store) => createTrip(store, KEY, 5 as unknown as string)],
  ["a trip ID that isn't one", (store) => renameTrip(store, "trip-1", "Ski Week")],
  ["a delete of anything", (store) => deleteTrip(store, "trip-1", 0)],
  ["a category that isn't one", (store) => addTripCategory(store, LAKE, { name: "Food", planned: 5 as unknown as string })],
  ["an order that isn't a list", (store) => orderTripCategories(store, LAKE, "up" as unknown as string[])],
  ["a category ID that isn't one", (store) => deleteTripCategory(store, LAKE, { id: "cat-1", shownTransactions: 0, shownPlannedMinor: null })],
  ["amounts by something else", (store) => savePlannedAmounts(store, LAKE, { "cat-1": "5" })],
])("refuses %s before it asks for anything", async (_name, act) => {
  const store = fakeStore();

  expect(await act(store)).toMatchObject({ ok: false });
  for (const ask of Object.values(store)) expect(ask).not.toHaveBeenCalled();
});
