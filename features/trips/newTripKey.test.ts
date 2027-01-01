import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isStoredId } from "@/features/import/storedTransactions";

/** What the tab keeps, which a reload leaves as it is. */
let kept: Map<string, string>;

beforeEach(() => {
  kept = new Map();
  vi.stubGlobal("sessionStorage", {
    getItem: (name: string) => kept.get(name) ?? null,
    setItem: (name: string, value: string) => void kept.set(name, value),
    removeItem: (name: string) => void kept.delete(name),
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

/** The module as a page that has just loaded gets it, with nothing in memory. */
async function loadPage() {
  vi.resetModules();
  return import("./newTripKey");
}

describe("the tab's key for a new trip", () => {
  it("stays the same after a reload, until a trip is made and answered", async () => {
    const before = (await loadPage()).newTripKey();
    const { newTripKey, forgetNewTripKey } = await loadPage();

    expect(isStoredId(before)).toBe(true);
    expect(newTripKey()).toBe(before);

    forgetNewTripKey();
    expect(newTripKey()).not.toBe(before);
  });

  it("isn't another tab's", async () => {
    const { newTripKey } = await loadPage();
    const mine = newTripKey();
    kept = new Map();

    expect(newTripKey()).not.toBe(mine);
  });

  it("replaces what isn't a key, so New Trip still works", async () => {
    kept.set("new-trip-key", "lake");
    const key = (await loadPage()).newTripKey();

    expect(isStoredId(key)).toBe(true);
    expect((await loadPage()).newTripKey()).toBe(key);
  });
});
