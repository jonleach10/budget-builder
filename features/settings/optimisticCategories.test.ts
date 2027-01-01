import { describe, expect, it } from "vitest";
import { inPositionOrder } from "@/lib/ordering";
import type { CategoryRow, CategoryUsage } from "./categories";
import {
  addCategory,
  deleteCategory,
  moveCategory,
  renameCategory,
  type CategoryStore,
} from "./categoryChanges";
import {
  withCategoryChange,
  type CategoryChange,
  type ShownCategory,
} from "./optimisticCategories";

const UNUSED: CategoryUsage = { transactions: 0, splitParts: 0, rules: 0, budgetAmounts: 0 };

/** A store that keeps what's written, so the list after a change can be read back. */
function memoryStore(start: readonly CategoryRow[]) {
  let rows = start.map((row) => ({ ...row }));
  let added = 0;
  const store: CategoryStore = {
    list: async () => rows.map((row) => ({ ...row })),
    usage: async () => UNUSED,
    insert: async (row) => {
      added += 1;
      rows.push({ id: `stored-${added}`, ...row });
      return "done";
    },
    update: async (id, changes) => {
      rows = rows.map((row) => (row.id === id ? { ...row, ...changes } : row));
      return "done";
    },
    remove: async (id) => {
      rows = rows.filter((row) => row.id !== id);
      return "done";
    },
  };
  return { store, stored: () => inPositionOrder(rows) };
}

/** What the server does with the same change. */
async function stored(start: readonly CategoryRow[], change: CategoryChange) {
  const { store, stored: read } = memoryStore(start);
  switch (change.kind) {
    case "add":
      await addCategory(store, change.name);
      break;
    case "rename":
      await renameCategory(store, change.id, change.name);
      break;
    case "move":
      await moveCategory(store, change.id, change.direction);
      break;
    case "delete":
      await deleteCategory(store, change.id);
      break;
  }
  return read();
}

/** Names and order, which is what the list shows. */
const shown = (rows: readonly { name: string }[]) => rows.map(({ name }) => name);

const SPACED: CategoryRow[] = [
  { id: "c-groceries", name: "Groceries", position: 0 },
  { id: "c-dining", name: "Dining", position: 1 },
  { id: "c-gas", name: "Gas", position: 2 },
  { id: "c-pets", name: "Pets", position: 7 },
];
// Positions default to 0, so a list can tie everywhere until a move numbers it.
const TIED: CategoryRow[] = inPositionOrder([
  { id: "b", name: "Bills", position: 0 },
  { id: "a", name: "Auto", position: 0 },
  { id: "d", name: "Dining", position: 0 },
  { id: "c", name: "Coffee", position: 0 },
]);

const CHANGES: CategoryChange[] = [
  { kind: "add", name: "  Travel  " },
  { kind: "add", name: "" },
  { kind: "add", name: "groceries " },
  { kind: "rename", id: "c-dining", name: " Eating Out " },
  { kind: "rename", id: "c-dining", name: "DINING" },
  { kind: "rename", id: "c-dining", name: "gas" },
  { kind: "rename", id: "c-dining", name: "   " },
  { kind: "rename", id: "missing", name: "Anything" },
  { kind: "move", id: "c-gas", direction: "up" },
  { kind: "move", id: "c-gas", direction: "down" },
  { kind: "move", id: "c-groceries", direction: "up" },
  { kind: "move", id: "c-pets", direction: "down" },
  { kind: "move", id: "missing", direction: "up" },
  { kind: "delete", id: "c-dining" },
  { kind: "delete", id: "missing" },
];

describe("withCategoryChange", () => {
  // The same changes on the tied list, by its first, second, third and last rows.
  const TIED_IDS: Record<string, string> = {
    "c-groceries": "a",
    "c-dining": "b",
    "c-gas": "c",
    "c-pets": "d",
  };

  for (const start of [SPACED, TIED]) {
    const changes = CHANGES.map((change) =>
      start === TIED && "id" in change && change.id in TIED_IDS
        ? { ...change, id: TIED_IDS[change.id] }
        : change,
    );

    for (const change of changes) {
      it(`shows what the server stores: ${JSON.stringify(change)} on ${start === TIED ? "tied" : "spaced"} positions`, async () => {
        expect(shown(withCategoryChange(start, change))).toEqual(
          shown(await stored(start, change)),
        );
      });
    }
  }

  it("marks an added category as pending until the server's list arrives", () => {
    const after = withCategoryChange(SPACED, { kind: "add", name: " Travel " });

    expect(after.at(-1)).toEqual({
      id: "pending:Travel",
      name: "Travel",
      position: 8,
      pending: true,
    });
    expect(after.slice(0, -1)).toEqual(SPACED);
  });

  it("can't add the same name twice while the first is pending", () => {
    const once = withCategoryChange(SPACED, { kind: "add", name: "Travel" });
    expect(withCategoryChange(once, { kind: "add", name: "travel" })).toEqual(once);
  });

  it("never changes the list it was given, so dropping the result rolls it back", () => {
    const start: ShownCategory[] = SPACED.map((row) => ({ ...row }));
    const copy = structuredClone(start);

    for (const change of CHANGES) withCategoryChange(start, change);

    expect(start).toEqual(copy);
  });

  it("applies changes made one after another", () => {
    const moved = withCategoryChange(SPACED, { kind: "move", id: "c-gas", direction: "up" });
    const renamed = withCategoryChange(moved, {
      kind: "rename",
      id: "c-gas",
      name: "Fuel",
    });

    expect(shown(renamed)).toEqual(["Groceries", "Fuel", "Dining", "Pets"]);
  });
});
