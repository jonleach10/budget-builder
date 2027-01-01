import { describe, expect, it } from "vitest";
import type { AccountRow, CategoryRow } from "@/features/budget/rows";
import type { StoredTransaction } from "@/features/import/storedTransactions";
import { editedLine, withRowEdit } from "./optimisticRows";
import { editRow, type RowEdit, type RowEditStore } from "./rowEdits";
import { buildTransactionsScreen, type TransactionsRow } from "./transactionsScreenData";

const ACCOUNTS: AccountRow[] = [
  { id: "acc-us", name: "Joint Checking", country: "US" },
  { id: "acc-card", name: "Card", country: "US" },
];

const CATEGORIES: CategoryRow[] = [
  { id: "cat-groceries", name: "Groceries", position: 0 },
  { id: "cat-dining", name: "Dining", position: 1 },
];

function row(id: string, extra: Partial<StoredTransaction> = {}): StoredTransaction {
  return {
    id,
    accountId: "acc-us",
    fingerprint: `fingerprint-${id}`,
    postedOn: "2026-10-03",
    amount: { minor: -4000, currency: "USD" },
    base: { minor: -4000, currency: "USD" },
    description: `SAMPLE ${id.toUpperCase()}`,
    type: "spending",
    categoryId: "cat-groceries",
    categorySource: "manual",
    suggestedCategoryId: null,
    note: null,
    hidden: false,
    possibleDuplicate: false,
    transferPairId: null,
    ...extra,
  };
}

const ROWS: (StoredTransaction & Pick<TransactionsRow, "parts">)[] = [
  row("categorized"),
  // Its parts have the types and categories, so an edit that names one is refused.
  {
    ...row("split", { type: "split", categoryId: null, categorySource: null }),
    parts: [
      { id: "p1", position: 0, amount_minor: -3000, type: "spending", category_id: "cat-dining", note: "Soup" },
      { id: "p2", position: 1, amount_minor: -1000, type: "personal", category_id: null, note: null },
    ],
  },
  row("open", { categoryId: null, categorySource: null }),
  row("untyped", { type: null, categoryId: null, categorySource: null }),
  row("income", { type: "income", categoryId: null, categorySource: null }),
  row("labelled", { note: "Corner shop" }),
  row("hidden", { hidden: true }),
  row("unknown-category", { categoryId: "cat-gone" }),
  row("pair-out", { type: "transfer", categoryId: null, transferPairId: "pair-1" }),
  row("pair-in", {
    accountId: "acc-card",
    amount: { minor: 4000, currency: "USD" },
    base: { minor: 4000, currency: "USD" },
    type: "transfer",
    categoryId: null,
    transferPairId: "pair-1",
  }),
];

const EDITS: RowEdit[] = [
  { categoryId: "cat-dining" },
  { type: "income" },
  { type: null },
  { type: "spending" },
  { type: "transfer" },
  { categoryId: null },
  { label: "  Corner market  " },
  { label: "   " },
  { label: "x".repeat(140) },
  { hidden: true },
  { hidden: false },
  { possibleDuplicate: false },
  { type: "income", label: "Pay", hidden: true },
  { type: "spending", categoryId: "cat-dining", label: "Lunch" },
  {},
  // Refused by editRow, so nothing changes.
  { type: "income", categoryId: "cat-dining" },
  { categoryId: "" },
  { description: "changed" } as RowEdit,
];

/** A store that keeps what's written, so the screen after a save can be built again. */
function memoryStore(start: readonly StoredTransaction[]) {
  let rows = start.map((stored) => ({ ...stored }));
  const store: RowEditStore = {
    read: async (id) => {
      const found = rows.find((stored) => stored.id === id);
      return found === undefined
        ? null
        : {
            type: found.type,
            category_id: found.categoryId,
            transfer_pair_id: found.transferPairId,
          };
    },
    clearPair: async (pairId) => {
      rows = rows.map((stored) =>
        stored.transferPairId === pairId
          ? { ...stored, type: null, categoryId: null, categorySource: null, transferPairId: null }
          : stored,
      );
      return "done";
    },
    update: async (id, pairId, changes) => {
      const found = rows.find((stored) => stored.id === id);
      if (found === undefined || found.transferPairId !== pairId) return "missing";
      rows = rows.map((stored) =>
        stored.id === id
          ? {
              ...stored,
              ...(changes.type === undefined ? {} : { type: changes.type }),
              ...(changes.category_id === undefined ? {} : { categoryId: changes.category_id }),
              ...(changes.note === undefined ? {} : { note: changes.note }),
              ...(changes.hidden === undefined ? {} : { hidden: changes.hidden }),
            }
          : stored,
      );
      return "done";
    },
    updateAsShown: async () => {
      throw new Error("not used without a shown row");
    },
    updateInReview: async () => {
      throw new Error("not used by editRow");
    },
    undoSort: async () => {
      throw new Error("not used by editRow");
    },
  };
  return { store, rows: () => rows };
}

const screenOf = (rows: readonly StoredTransaction[]) =>
  buildTransactionsScreen({
    rows,
    links: [],
    accounts: ACCOUNTS,
    categories: CATEGORIES,
    splitShops: new Set(),
  });

describe("editedLine", () => {
  const before = screenOf(ROWS);

  for (const stored of ROWS) {
    for (const edit of EDITS) {
      it(`shows what editRow stores: ${JSON.stringify(edit)} on ${stored.id}`, async () => {
        const { store, rows } = memoryStore(ROWS);
        await editRow(store, stored.id, edit);
        const after = screenOf(rows()).lines.find(({ id }) => id === stored.id);
        const line = before.lines.find(({ id }) => id === stored.id);
        if (line === undefined) throw new Error("no line");

        expect(editedLine(line, edit, before.categories)).toEqual(after);
      });
    }
  }

  it("drops what a row says about reimbursements once its links stop counting", () => {
    const [line] = before.lines.filter(({ id }) => id === "categorized");
    const links = { kind: "payment", counted: "$20.00", paidBack: [] } as const;
    const paidBack = { ...line, links: { ...links, paidBack: [] } };
    const after = (edit: RowEdit) => editedLine(paidBack, edit, before.categories).links;

    expect(after({ type: "personal" })).toBeNull();
    expect(after({ hidden: true })).toBeNull();
    expect(after({ categoryId: "cat-dining" })).toEqual(links);
    expect(after({ label: "Lunch" })).toEqual(links);
  });

  it("leaves the other row of a broken pair to the server", () => {
    const changed = withRowEdit(
      before.lines,
      { id: "pair-out", edit: { type: "spending" } },
      before.categories,
    );

    expect(changed.find(({ id }) => id === "pair-out")).toMatchObject({
      paired: false,
      pairedWith: null,
      links: null,
      needsReview: true,
    });
    expect(changed.find(({ id }) => id === "pair-in")).toBe(
      before.lines.find(({ id }) => id === "pair-in"),
    );
  });
});

describe("an edit of a split row", () => {
  const stored = () => memoryStore(ROWS);
  const splitLine = (rows: readonly StoredTransaction[]) =>
    screenOf(rows).lines.find(({ id }) => id === "split");

  it.each<RowEdit>([
    { type: "income" },
    { type: null },
    { type: "spending", categoryId: "cat-dining", label: "Lunch" },
    { categoryId: "cat-dining" },
    { categoryId: null, hidden: true },
  ])("is refused in clear words when it names a type or category: %j", async (edit) => {
    const { store, rows } = stored();

    expect(await editRow(store, "split", edit)).toEqual({
      ok: false,
      message:
        "This row wasn't saved, because it's split into parts and each part has its own type and category. You can see the parts on Transactions.",
    });
    expect(splitLine(rows())).toEqual(splitLine(ROWS));
  });

  it("is refused before anything is written when the screen knew it was split", async () => {
    const { store } = stored();
    const shown = { type: "split", categoryId: null, paired: false } as const;

    // The store throws if a shown row is written, and it has nothing to read.
    const result = await editRow({ ...store, read: async () => null }, "split", { type: "income" }, shown);
    expect(result).toMatchObject({ ok: false, message: expect.stringContaining("split into parts") });
  });

  it("stores a label and hiding, and keeps every part", async () => {
    const { store, rows } = stored();

    expect(await editRow(store, "split", { label: "October bill", hidden: true })).toEqual({ ok: true });
    expect(splitLine(rows())).toMatchObject({
      title: "October bill",
      bankText: "SAMPLE SPLIT",
      hidden: true,
      type: "split",
      split: splitLine(ROWS)?.split,
    });
  });
});

describe("withRowEdit", () => {
  it("changes only the edited line, and never the lines it was given", () => {
    const before = screenOf(ROWS);
    const copy = structuredClone(before.lines);

    const changed = withRowEdit(
      before.lines,
      { id: "open", edit: { categoryId: "cat-dining" } },
      before.categories,
    );

    expect(before.lines).toEqual(copy);
    expect(changed.filter((line, index) => line !== before.lines[index])).toHaveLength(1);
    expect(changed.find(({ id }) => id === "open")).toMatchObject({
      category: "Dining",
      needsReview: false,
    });
  });

  it("shows a reimbursement as the function leaves it, with the rest of the edit", () => {
    const before = screenOf(ROWS);
    const saved = (id: string) =>
      withRowEdit(before.lines, { id, edit: { label: "Sam" }, reimbursement: true }, before.categories).find(
        (line) => line.id === id,
      );

    for (const id of ["untyped", "pair-in", "categorized"]) {
      expect(saved(id)).toMatchObject({
        title: "Sam",
        type: "reimbursement",
        typeLabel: "Reimbursement",
        category: null,
        needsReview: false,
        paired: false,
      });
    }
  });

  it("changes nothing for a line that's no longer in the month", () => {
    const before = screenOf(ROWS);

    expect(
      withRowEdit(before.lines, { id: "gone", edit: { hidden: true } }, before.categories),
    ).toEqual(before.lines);
  });
});
