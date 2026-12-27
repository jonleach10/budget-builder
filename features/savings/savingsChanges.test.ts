import { describe, expect, it, vi } from "vitest";
import {
  correctBalance,
  deleteBalance,
  enterBalance,
  type NewBalance,
  type SavingsChangeStore,
  type ShownEntry,
} from "./savingsChanges";

/** Every account, day and amount here is made up. */

const id = (last: string) => `00000000-0000-4000-8000-0000000000${last}`;
const [ACCOUNT, FIRST, SECOND] = [id("a1"), id("e1"), id("e2")];
const TODAY = "2026-11-08";

const OCT_1: ShownEntry = { id: FIRST, on: "2026-10-01", amountMinor: 985_000 };
const MAR_31: ShownEntry = { id: SECOND, on: "2026-03-31", amountMinor: 720_415 };
const NEW = { on: "2026-10-31", amountMinor: 990_000 };

/** Holds entries as the table does: one a day. Nothing else about it is clever. */
function fakeStore(entries: readonly ShownEntry[], changes: Partial<SavingsChangeStore> = {}) {
  const stored = new Map(entries.map((entry) => [entry.id, entry]));
  const on = (day: string) => [...stored.values()].find((entry) => entry.on === day) ?? null;
  const store: SavingsChangeStore = {
    entry: vi.fn<SavingsChangeStore["entry"]>(async (entryId) => stored.get(entryId) ?? null),
    entryOn: vi.fn<SavingsChangeStore["entryOn"]>(async (_accountId, day) => on(day)),
    add: vi.fn<SavingsChangeStore["add"]>(async (_accountId, balance) => {
      if (on(balance.on) !== null) return "taken";
      stored.set("added", { id: "added", ...balance });
      return "done";
    }),
    change: vi.fn<SavingsChangeStore["change"]>(async (entryId, balance) => {
      if (!stored.has(entryId)) return "missing";
      const other = on(balance.on);
      if (other !== null && other.id !== entryId) return "taken";
      stored.set(entryId, { id: entryId, ...balance });
      return "done";
    }),
    remove: vi.fn<SavingsChangeStore["remove"]>(async (entryId) =>
      stored.delete(entryId) ? "done" : "missing",
    ),
    ...changes,
  };
  return { store, held: () => [...stored.values()].map((entry) => [entry.on, entry.amountMinor]) };
}

function expectNoWrite(store: SavingsChangeStore) {
  for (const write of [store.add, store.change, store.remove]) expect(write).not.toHaveBeenCalled();
}

const HELD = [
  ["2026-10-01", 985_000],
  ["2026-03-31", 720_415],
];

describe("entering a balance", () => {
  const enter = (store: SavingsChangeStore, entered: Partial<NewBalance> = {}) =>
    enterBalance(store, { accountId: ACCOUNT, balance: NEW, replaces: null, ...entered }, TODAY);

  it("adds one for a day that has none", async () => {
    const { store, held } = fakeStore([OCT_1, MAR_31]);

    expect(await enter(store)).toEqual({ ok: true });
    expect(held()).toEqual([...HELD, ["2026-10-31", 990_000]]);
  });

  it("replaces the one of the same day that the owner was shown", async () => {
    const { store, held } = fakeStore([OCT_1, MAR_31]);
    const balance = { on: OCT_1.on, amountMinor: 988_000 };

    expect(await enter(store, { balance, replaces: OCT_1 })).toEqual({ ok: true });
    expect(held()).toEqual([["2026-10-01", 988_000], HELD[1]]);
  });

  it.each<[string, Partial<NewBalance>]>([
    ["the day got one that wasn't shown", { balance: { on: OCT_1.on, amountMinor: 1 } }],
    [
      "the one shown has another amount by now",
      { balance: { on: OCT_1.on, amountMinor: 1 }, replaces: { ...OCT_1, amountMinor: 5 } },
    ],
    [
      "the one shown was replaced by another",
      { balance: { on: OCT_1.on, amountMinor: 1 }, replaces: { ...OCT_1, id: id("e9") } },
    ],
    ["the one shown is gone", { replaces: { ...OCT_1, on: NEW.on } }],
  ])("saves nothing when %s", async (_why, entered) => {
    const { store, held } = fakeStore([OCT_1, MAR_31]);

    expect(await enter(store, entered)).toMatchObject({
      ok: false,
      message: expect.stringContaining("Nothing was saved, because the balances entered"),
    });
    expectNoWrite(store);
    expect(held()).toEqual(HELD);
  });

  it("is done, and writes nothing, when it's sent again after a lost reply", async () => {
    const added = fakeStore([OCT_1, { id: id("e3"), ...NEW }]);
    expect(await enter(added.store)).toEqual({ ok: true });
    expectNoWrite(added.store);

    // The replacement went in, so what the owner was shown is no longer stored.
    const replaced = fakeStore([{ ...OCT_1, amountMinor: 988_000 }]);
    const balance = { on: OCT_1.on, amountMinor: 988_000 };
    expect(await enter(replaced.store, { balance, replaces: OCT_1 })).toEqual({ ok: true });
    expectNoWrite(replaced.store);
  });

  it("takes zero, a balance below zero, and the newest day there can be", async () => {
    for (const balance of [
      { on: "2026-10-31", amountMinor: 0 },
      { on: "2026-10-30", amountMinor: -12_345 },
      { on: TODAY, amountMinor: 1 },
    ]) {
      expect(await enter(fakeStore([]).store, { balance })).toEqual({ ok: true });
    }
  });

  it.each<[string, Partial<Record<keyof NewBalance, unknown>>]>([
    ["a day after today", { balance: { ...NEW, on: "2026-11-09" } }],
    ["a day that isn't one", { balance: { ...NEW, on: "2026-02-30" } }],
    ["a year that's half typed", { balance: { ...NEW, on: "0202-10-20" } }],
    ["no day", { balance: { amountMinor: 1 } }],
    ["part of a cent", { balance: { ...NEW, amountMinor: 1.5 } }],
    ["an amount as text", { balance: { ...NEW, amountMinor: "1" } }],
    ["more than the most", { balance: { ...NEW, amountMinor: 1_000_000_001 } }],
    ["less than the least", { balance: { ...NEW, amountMinor: -1_000_000_001 } }],
    ["no balance", { balance: null }],
    ["an account that isn't an ID", { accountId: "acct-1" }],
    ["a shown entry that isn't one", { replaces: { id: "e1" } }],
  ])("refuses %s without asking the database", async (_what, entered) => {
    const { store } = fakeStore([OCT_1]);

    expect(await enter(store, entered as Partial<NewBalance>)).toEqual({
      ok: false,
      message: "The balance wasn't saved. Try again.",
    });
    expect(store.entryOn).not.toHaveBeenCalled();
    expectNoWrite(store);
  });

  it.each([
    ["the day can't be read", { entryOn: async () => "failed" as const }, "Try again."],
    ["it can't be written", { add: async () => "failed" as const }, "Try again."],
    ["the day was taken in between", { add: async () => "taken" as const }, "have changed"],
    [
      "the account is gone",
      { add: async () => "missing" as const },
      "Nothing was saved, because this account is no longer a savings account.",
    ],
  ])("says so when %s", async (_why, changes, said) => {
    expect(await enter(fakeStore([], changes).store)).toMatchObject({
      ok: false,
      message: expect.stringContaining(said),
    });
  });
});

describe("correcting a balance", () => {
  const correct = (store: SavingsChangeStore, shown: ShownEntry, balance = NEW) =>
    correctBalance(store, shown, { balance, newestDay: TODAY });

  it("changes the day and the amount of the entry shown, and no other", async () => {
    const { store, held } = fakeStore([OCT_1, MAR_31]);

    expect(await correct(store, OCT_1)).toEqual({ ok: true });
    expect(held()).toEqual([["2026-10-31", 990_000], HELD[1]]);
  });

  it("saves nothing when the entry isn't what was shown, or is gone", async () => {
    const { store, held } = fakeStore([OCT_1, MAR_31]);

    for (const shown of [{ ...OCT_1, amountMinor: 5 }, { ...OCT_1, on: "2026-10-05" }, { ...OCT_1, id: id("e9") }]) {
      expect(await correct(store, shown)).toMatchObject({
        ok: false,
        message: expect.stringContaining("have changed"),
      });
    }
    expectNoWrite(store);
    expect(held()).toEqual(HELD);
  });

  it("never replaces another entry by moving onto its day", async () => {
    const { store, held } = fakeStore([OCT_1, MAR_31]);

    expect(await correct(store, OCT_1, { on: MAR_31.on, amountMinor: 1 })).toMatchObject({
      ok: false,
      message: expect.stringContaining("that date already has a balance"),
    });
    expect(held()).toEqual(HELD);
  });

  it("is done when it's sent again after a lost reply", async () => {
    const { store } = fakeStore([{ id: OCT_1.id, ...NEW }]);

    expect(await correct(store, OCT_1)).toEqual({ ok: true });
    expectNoWrite(store);
  });

  it("refuses a day after today without asking the database", async () => {
    const { store } = fakeStore([OCT_1]);

    expect(await correct(store, OCT_1, { ...NEW, on: "2026-11-09" })).toMatchObject({ ok: false });
    expect(store.entry).not.toHaveBeenCalled();
  });

  it("says so when it can't be read or written", async () => {
    for (const changes of [{ entry: async () => "failed" as const }, { change: async () => "failed" as const }]) {
      expect(await correct(fakeStore([OCT_1], changes).store, OCT_1)).toEqual({
        ok: false,
        message: "The balance wasn't saved. Try again.",
      });
    }
  });
});

describe("deleting a balance", () => {
  it("deletes the entry shown, and no other", async () => {
    const { store, held } = fakeStore([OCT_1, MAR_31]);

    expect(await deleteBalance(store, OCT_1)).toEqual({ ok: true });
    expect(held()).toEqual([HELD[1]]);
  });

  it("deletes nothing when the entry isn't what was shown", async () => {
    const { store, held } = fakeStore([OCT_1, MAR_31]);

    for (const shown of [{ ...OCT_1, amountMinor: 5 }, { ...OCT_1, on: "2026-10-05" }]) {
      expect(await deleteBalance(store, shown)).toMatchObject({
        ok: false,
        message: expect.stringContaining("Nothing was deleted"),
      });
    }
    expectNoWrite(store);
    expect(held()).toEqual(HELD);
  });

  it("is done when it's gone already, as after a lost reply", async () => {
    const { store } = fakeStore([MAR_31]);

    expect(await deleteBalance(store, OCT_1)).toEqual({ ok: true });
    expectNoWrite(store);
  });

  it("says so when it can't be read or deleted, or isn't an entry", async () => {
    const NOT_DELETED = { ok: false, message: "The balance wasn't deleted. Try again." };
    for (const changes of [{ entry: async () => "failed" as const }, { remove: async () => "failed" as const }]) {
      expect(await deleteBalance(fakeStore([OCT_1], changes).store, OCT_1)).toEqual(NOT_DELETED);
    }
    expect(await deleteBalance(fakeStore([]).store, { id: "e1" } as ShownEntry)).toEqual(NOT_DELETED);
  });
});
