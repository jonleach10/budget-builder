import { describe, expect, it } from "vitest";
import { editedLine } from "@/features/transactions/optimisticRows";
import type { RowEdit } from "@/features/transactions/rowEdits";
import type { TransactionLine } from "@/features/transactions/transactionsScreenData";
import { keepOpenInPlace, type OpenPlace } from "./groupOrder";
import {
  groupList,
  leavesReview,
  openLine,
  withGroupChange,
  withLeaving,
  type ShownGroup,
} from "./optimisticInbox";
import type { MerchantGroup } from "./reviewInbox";

const CATEGORIES = [
  { id: "cat-dining", name: "Dining" },
  { id: "cat-gas", name: "Gas" },
];

function line(id: string, extra: Partial<TransactionLine> = {}): TransactionLine {
  return {
    id,
    date: "Oct 3",
    title: "SAMPLE DELI",
    bankText: null,
    purpose: null,
    bankType: null,
    bankCategory: null,
    accountId: "acc-us",
    account: "Joint Checking",
    type: "spending",
    typeLabel: "Spending",
    categoryId: null,
    category: null,
    amount: "-$12.00",
    original: null,
    needsReview: true,
    paired: false,
    pairedWith: null,
    moneyIn: false,
    charge: { postedOn: "2026-10-03", amount: { minor: -1200, currency: "USD" } },
    links: null,
    hidden: false,
    ...extra,
  };
}

function group(key: string, rows: TransactionLine[]): MerchantGroup {
  return {
    key,
    name: key,
    detail: "Same bank text",
    count: rows.length,
    countText: `${rows.length} rows`,
    total: "-$36.00",
    phoneDetail: `${rows.length} rows`,
    suggestion: null,
    rows,
  };
}

const DELI = group("sample deli", [
  line("d1"),
  line("d2", { title: "Old label", bankText: "SAMPLE DELI" }),
  line("d3", { type: null, typeLabel: null }),
]);
const GAS = group("sample gas", [line("g1", { title: "SAMPLE GAS" }), line("g2", { title: "SAMPLE GAS" })]);
const BOOKS = group("sample books", [line("b1", { title: "SAMPLE BOOKS" })]);
const GROUPS: ShownGroup[] = [DELI, GAS, BOOKS];

describe("withGroupChange", () => {
  it("takes an accepted group out, and leaves the others as they were", () => {
    const after = withGroupChange(GROUPS, { kind: "accept", key: "sample gas" }, CATEGORIES);

    expect(after.map(({ key, leaving }) => [key, leaving ?? false])).toEqual([
      ["sample deli", false],
      ["sample gas", true],
      ["sample books", false],
    ]);
    expect(after[0]).toBe(DELI);
    expect(after[2]).toBe(BOOKS);
  });

  it("shows Change All's label on every row of the group, with the bank text under it", () => {
    const after = withGroupChange(
      GROUPS,
      { kind: "label", key: "sample deli", label: "  Corner deli  " },
      CATEGORIES,
    );

    expect(after[0].rows.map(({ title, bankText }) => [title, bankText])).toEqual([
      ["Corner deli", "SAMPLE DELI"],
      ["Corner deli", "SAMPLE DELI"],
      ["Corner deli", "SAMPLE DELI"],
    ]);
    // The rows stay in review, with their type and category.
    expect(after[0].rows.map(({ type, needsReview }) => [type, needsReview])).toEqual([
      ["spending", true],
      ["spending", true],
      [null, true],
    ]);
    expect(after[0]).toMatchObject({ count: 3, total: "-$36.00" });
    expect(after.slice(1)).toEqual(GROUPS.slice(1));
  });

  it("clears every label for a blank Change All, as the server does", () => {
    const after = withGroupChange(GROUPS, { kind: "label", key: "sample deli", label: "  " }, CATEGORIES);

    expect(after[0].rows[1]).toMatchObject({ title: "SAMPLE DELI", bankText: null });
    expect(after[0].rows).toEqual(
      DELI.rows.map((row) => editedLine(row, { label: "  " }, CATEGORIES)),
    );
  });

  it("shows only an edited row's new title in its group, leaving the rest to the server", () => {
    const after = withGroupChange(
      GROUPS,
      { kind: "edit", id: "g2", edit: { label: "Fuel stop", categoryId: "cat-gas" } },
      CATEGORIES,
    );

    expect(after[1].rows[1]).toEqual({ ...GAS.rows[1], title: "Fuel stop", bankText: "SAMPLE GAS" });
    expect(after[1]).toMatchObject({ count: 2, countText: "2 rows" });
    expect(after[0]).toBe(DELI);
  });

  it("changes nothing for a group or row that's gone", () => {
    expect(withGroupChange(GROUPS, { kind: "accept", key: "gone" }, CATEGORIES)).toEqual(GROUPS);
    expect(withGroupChange(GROUPS, { kind: "label", key: "gone", label: "x" }, CATEGORIES)).toEqual(GROUPS);
    expect(withGroupChange(GROUPS, { kind: "edit", id: "gone", edit: { label: "x" } }, CATEGORIES)).toEqual(GROUPS);
  });

  it("never changes the groups it was given, so dropping the result rolls it back", () => {
    const copy = structuredClone(GROUPS);

    withGroupChange(GROUPS, { kind: "accept", key: "sample deli" }, CATEGORIES);
    withGroupChange(GROUPS, { kind: "label", key: "sample deli", label: "x" }, CATEGORIES);
    withGroupChange(GROUPS, { kind: "edit", id: "d1", edit: { label: "x" } }, CATEGORIES);

    expect(GROUPS).toEqual(copy);
  });
});

describe("groupList", () => {
  /** The list as MerchantGroups built it before optimistic accepts. */
  function before(groups: readonly MerchantGroup[], place: OpenPlace | null | undefined) {
    const openKey = place === null ? null : place?.key;
    const shownKey = groups.some(({ key }) => key === openKey)
      ? openKey
      : openKey === null
        ? null
        : groups[0]?.key;
    return keepOpenInPlace(groups, place ?? null).map((group) => ({
      group,
      open: group.key === shownKey,
      hidden: false,
    }));
  }

  const PLACES: (OpenPlace | null | undefined)[] = [
    undefined,
    null,
    { key: "sample gas", index: 1 },
    { key: "sample books", index: 0 },
    { key: "gone", index: 1 },
  ];

  for (const place of PLACES) {
    it(`with nothing leaving, is the list it always was: ${JSON.stringify(place)}`, () => {
      expect(groupList(GROUPS, place).items).toEqual(before(GROUPS, place));
    });
  }

  it("opens the largest group left at once when the open one is accepted, and keeps that one hidden and open", () => {
    const accepted = withGroupChange(GROUPS, { kind: "accept", key: "sample deli" }, CATEGORIES);
    const { items, shown } = groupList(accepted, { key: "sample deli", index: 0 });

    expect(items.map(({ group, open, hidden }) => [group.key, open, hidden])).toEqual([
      ["sample gas", true, false],
      ["sample books", false, false],
      ["sample deli", true, true],
    ]);
    expect(shown.map(({ key }) => key)).toEqual(["sample gas", "sample books"]);
    // Once the server's inbox arrives without it, and the place is cleared, the same group is open.
    expect(groupList([GAS, BOOKS], undefined).items.map(({ group, open }) => [group.key, open])).toEqual([
      ["sample gas", true],
      ["sample books", false],
    ]);
  });

  it("brings an accepted group back where it was, open, when the accept is refused", () => {
    const place = { key: "sample gas", index: 1 };
    const accepted = withGroupChange(GROUPS, { kind: "accept", key: "sample gas" }, CATEGORIES);

    expect(groupList(accepted, place).items.find(({ hidden }) => !hidden)?.open).toBe(true);
    // React drops the optimistic groups, which is the list before the accept.
    expect(groupList(GROUPS, place).items).toEqual(before(GROUPS, place));
  });

  it("shows nothing open when the last group is leaving", () => {
    const accepted = withGroupChange([BOOKS], { kind: "accept", key: "sample books" }, CATEGORIES);
    const { items, shown } = groupList(accepted, undefined);

    expect(shown).toEqual([]);
    expect(items).toEqual([{ group: accepted[0], open: false, hidden: true }]);
  });
});

describe("leavesReview", () => {
  const EDITS: RowEdit[] = [
    { categoryId: "cat-dining" },
    { type: "spending", categoryId: "cat-gas" },
    { type: "income" },
    { type: "transfer" },
    { type: "personal", label: "x" },
    { type: "spending" },
    { type: null },
    { label: "Corner deli" },
    {},
  ];

  for (const start of [line("open"), line("untyped", { type: null, typeLabel: null })]) {
    for (const edit of EDITS) {
      it(`agrees with needsReview after the edit: ${JSON.stringify(edit)} on ${start.id}`, () => {
        expect(leavesReview(edit)).toBe(!editedLine(start, edit, CATEGORIES).needsReview);
      });
    }
  }
});

describe("openLine", () => {
  const opened = line("a", { title: "As it was opened" });

  it("is the row as it's stored now", () => {
    const now = line("a", { title: "As it's stored" });

    expect(openLine([line("b"), now], opened)).toBe(now);
  });

  it("is the row as it was opened once a save has taken it out of the list", () => {
    expect(openLine([line("b")], opened)).toBe(opened);
    expect(openLine([], opened)).toBe(opened);
  });

  it("is nothing while no row is open", () => {
    expect(openLine([line("a")], null)).toBeNull();
  });
});

describe("withLeaving", () => {
  it("adds IDs without changing the set it was given", () => {
    const start = new Set(["a"]);
    const after = withLeaving(start, ["b", "c"]);

    expect([...after].sort()).toEqual(["a", "b", "c"]);
    expect([...start]).toEqual(["a"]);
  });
});
