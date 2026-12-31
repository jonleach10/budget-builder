import { describe, expect, it } from "vitest";
import {
  deleteRefusal,
  validateCategoryName,
  type CategoryRow,
} from "./categories";

const CATEGORIES: CategoryRow[] = [
  { id: "cat-groceries", name: "Groceries", position: 0 },
  { id: "cat-dining", name: "Dining", position: 1 },
];

describe("validateCategoryName", () => {
  it("accepts a new name, without the space around it", () => {
    expect(validateCategoryName("  Pets ", CATEGORIES)).toEqual({
      ok: true,
      name: "Pets",
    });
  });

  // The schema's filled_text check treats these as blank. They're code points
  // because they would be invisible as characters in this file.
  const WIDE_BLANKS = [0x00a0, 0x2003, 0x3000, 0xfeff].map((code) =>
    String.fromCharCode(code),
  );

  it.each(["", "   ", "\t\n", ...WIDE_BLANKS])(
    "refuses a blank name: %j",
    (name) => {
      expect(validateCategoryName(name, CATEGORIES)).toEqual({
        ok: false,
        message: "Enter a category name.",
      });
    },
  );

  it.each(["Groceries", "groceries", " GROCERIES "])(
    "refuses a duplicate name: %j",
    (name) => {
      expect(validateCategoryName(name, CATEGORIES)).toEqual({
        ok: false,
        message: "A category with this name already exists. Enter a different name.",
      });
    },
  );

  it("compares names the way bank text is compared, so ß matches SS", () => {
    const stored = [{ id: "cat-road", name: "Straße", position: 0 }];

    expect(validateCategoryName("STRASSE", stored)).toMatchObject({ ok: false });
  });

  it("treats the capital sharp s as the same letter", () => {
    const stored = [{ id: "cat-road", name: "Straße", position: 0 }];
    const capital = String.fromCharCode(0x1e9e);

    expect(
      validateCategoryName(`STRA${capital}E`, stored),
    ).toMatchObject({ ok: false });
  });

  it("refuses a name that differs only by a run of spaces", () => {
    const stored = [{ id: "cat-out", name: "Eating Out", position: 0 }];

    expect(validateCategoryName("Eating  Out", stored)).toMatchObject({
      ok: false,
    });
  });

  it("refuses a name that a stored run of spaces already looks like", () => {
    const stored = [{ id: "cat-out", name: "Eating  Out", position: 0 }];

    expect(validateCategoryName("Eating Out", stored)).toMatchObject({
      ok: false,
    });
  });

  it("lets a category keep its own name", () => {
    expect(
      validateCategoryName("Groceries", CATEGORIES, "cat-groceries"),
    ).toEqual({ ok: true, name: "Groceries" });
  });

  it("lets a rename change only the case", () => {
    expect(
      validateCategoryName("GROCERIES", CATEGORIES, "cat-groceries"),
    ).toEqual({ ok: true, name: "GROCERIES" });
  });

  it("refuses a rename to another category's name", () => {
    expect(
      validateCategoryName("Dining", CATEGORIES, "cat-groceries"),
    ).toMatchObject({ ok: false });
  });
});

describe("deleteRefusal", () => {
  const UNUSED = { transactions: 0, splitParts: 0, rules: 0, budgetAmounts: 0 };

  it("allows a category nothing uses", () => {
    expect(deleteRefusal(UNUSED)).toBeNull();
  });

  it("names both counts, and no stored text, when a category is in use", () => {
    expect(
      deleteRefusal({ ...UNUSED, transactions: 214, rules: 2 }),
    ).toBe(
      "This category can't be deleted because it has 214 transactions and 2 rules. Change those first, then try again.",
    );
  });

  // The app can clear a budget amount but never remove it, so nothing the owner
  // changes would let the delete go ahead. The count holds amounts of 0, and
  // German amounts that US Only hides, so the message names no amount or count.
  it.each([
    ["alone", { ...UNUSED, budgetAmounts: 1 }],
    ["with rows and rules", { transactions: 214, splitParts: 3, rules: 2, budgetAmounts: 8 }],
  ])("asks for no change when a budget amount is stored, %s", (_use, usage) => {
    expect(deleteRefusal(usage)).toBe(
      "This category can't be deleted because it's been used in a budget. Budgets keep every category they've used, even at 0.00. You can rename it instead.",
    );
  });

  it.each([
    ["a transaction", { ...UNUSED, transactions: 1 }, "1 transaction and 0 rules"],
    ["a rule", { ...UNUSED, rules: 1 }, "0 transactions and 1 rule"],
    ["a split part", { ...UNUSED, splitParts: 1 }, "0 transactions, 1 split part and 0 rules"],
  ])("refuses when the only use is %s", (_use, usage, counts) => {
    expect(deleteRefusal(usage)).toContain(counts);
  });

  it("puts commas in large counts", () => {
    expect(
      deleteRefusal({ ...UNUSED, transactions: 1200 }),
    ).toContain("1,200 transactions");
  });
});
