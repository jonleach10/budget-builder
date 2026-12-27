import { describe, expect, it } from "vitest";
import {
  addedText,
  addRowsTitle,
  cantAddText,
  leftTexts,
  movesText,
  newCategoryText,
  notCountedText,
  selectedText,
  staysText,
} from "./bulkTripTexts";

const NONE = { changed: 0, already: 0, moved: 0, split: 0, missing: 0 };
const done = (counts: Partial<typeof NONE & { added: number }>) =>
  ({ ok: true, added: 0, ...NONE, ...counts }) as const;

describe("before a save", () => {
  it("counts the rows, with one in the singular", () => {
    expect([1, 3, 1200].map(selectedText)).toEqual([
      "1 row selected",
      "3 rows selected",
      "1,200 rows selected",
    ]);
    expect([1, 3].map(addRowsTitle)).toEqual(["Add 1 Row to a Trip", "Add 3 Rows to a Trip"]);
  });

  it("says what adding does to rows that are in a trip", () => {
    expect(movesText(1, "City Trip")).toBe("1 row is in another trip. Adding moves it to City Trip.");
    expect(movesText(2, "City Trip")).toBe("2 rows are in another trip. Adding moves them to City Trip.");
    expect(staysText(1, "City Trip")).toBe("1 row is already in City Trip, so it stays as it is.");
    expect(staysText(2, "City Trip")).toBe("2 rows are already in City Trip, so they stay as they are.");
    expect(newCategoryText(2, "City Trip", "Food")).toBe(
      "2 rows are already in City Trip. Adding changes their trip category to Food.",
    );
  });

  it("says which rows don't count or can't be added", () => {
    expect(notCountedText(1)).toBe(
      "1 row won't be in the trip's total. Only Spending rows that have a category and aren't hidden count.",
    );
    expect(cantAddText(1)).toBe(
      "1 row can't be added, because it has changed since this page loaded. Reload the page to see it.",
    );
    expect(cantAddText(2)).toBe(
      "2 rows can't be added, because they have changed since this page loaded. Reload the page to see them.",
    );
  });

  it("says nothing about no rows", () => {
    expect([
      movesText(0, "City Trip"),
      staysText(0, "City Trip"),
      newCategoryText(0, "City Trip", "Food"),
      notCountedText(0),
      cantAddText(0),
    ]).toEqual([null, null, null, null, null]);
  });
});

describe("after a save", () => {
  it.each([
    [done({ added: 1 }), "1 row added to City Trip."],
    [done({ added: 3 }), "3 rows added to City Trip."],
    [done({ added: 2, already: 1 }), "2 rows added to City Trip. 1 row was already there."],
    // In the trip already, so none of these was added to it.
    [done({ changed: 3 }), "3 rows in City Trip now have the trip category Museums."],
    [done({ added: 1, changed: 1 }), "1 row added to City Trip. 1 row in City Trip now has the trip category Museums."],
    // Sent again after its reply was lost, it added none this time.
    [done({ already: 3 }), "3 rows were already in City Trip."],
    [
      done({ added: 2, moved: 1 }),
      "2 rows added to City Trip. 1 row wasn't added, because its trip has changed since you selected it.",
    ],
  ])("says what happened to each row", (result, text) => {
    expect(addedText(result, "City Trip", "Museums")).toBe(text);
  });

  it("gives each reason a row was left its own sentence", () => {
    expect(leftTexts({ moved: 2, split: 1, missing: 1 })).toEqual([
      "2 rows weren't added, because their trips have changed since you selected them.",
      "1 row wasn't added, because it's split and each part has its own trip.",
      "1 row wasn't added, because it no longer exists.",
    ]);
    expect(leftTexts({ moved: 0, split: 0, missing: 0 })).toEqual([]);
  });
});
