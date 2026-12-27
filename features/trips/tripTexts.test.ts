import { describe, expect, it } from "vitest";
import {
  deleteTripCategoryText,
  deleteTripText,
  hiddenAccountsText,
  monthsText,
  notInTotalText,
  tripSubtitle,
} from "./tripTexts";

describe("monthsText", () => {
  it.each([
    [[], null],
    [["2026-12"], "Dec 2026"],
    [["2026-09", "2026-10"], "Sep and Oct 2026"],
    [["2026-12", "2027-01"], "Dec 2026 and Jan 2027"],
    [["2026-08", "2026-10", "2026-11"], "Aug to Nov 2026"],
    [["2026-11", "2026-12", "2027-01"], "Nov 2026 to Jan 2027"],
  ])("says %j as %s", (months, text) => {
    expect(monthsText(months)).toBe(text);
  });
});

describe("tripSubtitle", () => {
  it.each([
    [1, ["2026-12"], "1 row in Dec 2026."],
    [4, ["2026-09", "2026-10"], "4 rows across Sep and Oct 2026."],
    [1200, ["2026-08", "2026-10", "2026-11"], "1,200 rows from Aug to Nov 2026."],
  ])("puts %i rows and their months in a sentence", (rows, months, text) => {
    expect(tripSubtitle(rows, months, rows)).toBe(text);
  });

  it("tells a trip with nothing in it from one with nothing to show", () => {
    expect(tripSubtitle(0, [], 0)).toBe("No rows yet.");
    expect(tripSubtitle(0, [], 3)).toBe("No rows to show.");
  });
});

describe("what a total leaves out", () => {
  it.each([
    [{ rows: 0, parts: 0 }, null],
    [{ rows: 1, parts: 0 }, "1 row isn't in the total."],
    [{ rows: 2, parts: 0 }, "2 rows aren't in the total."],
    [{ rows: 0, parts: 1 }, "1 part isn't in the total."],
    [{ rows: 1, parts: 1 }, "1 row and 1 part aren't in the total."],
  ])("counts rows and parts apart, for %j", (left, text) => {
    expect(notInTotalText(left)).toBe(
      text === null ? null : `${text} Only Spending rows with a category count.`,
    );
  });

  it("names Left only when there's a plan", () => {
    expect(hiddenAccountsText(0, true)).toBeNull();
    expect(hiddenAccountsText(1, false)).toBe("1 row on hidden accounts isn't in the total.");
    expect(hiddenAccountsText(2, true)).toBe(
      "2 rows on hidden accounts aren't in the total or in Left.",
    );
  });
});

describe("what a delete says first", () => {
  it.each([
    [0, "Lake Weekend has no transactions."],
    [1, "Lake Weekend: 1 transaction leaves the trip and stays in the budget."],
    [12, "Lake Weekend: 12 transactions leave the trip and stay in the budget."],
  ])("of a trip with %i transactions", (transactions, text) => {
    expect(deleteTripText("Lake Weekend", transactions)).toBe(
      `${text} The trip, its categories and its planned amounts are deleted.`,
    );
  });

  it.each([
    [1, "$200.00", "Food: 1 transaction stays in Portugal Trip under No Trip Category. Its planned amount of $200.00 is deleted."],
    [2, null, "Food: 2 transactions stay in Portugal Trip under No Trip Category."],
    [0, "$200.00", "Food has no transactions. Its planned amount of $200.00 is deleted."],
  ])("of a trip category with %i transactions and a plan of %s", (transactions, planned, text) => {
    expect(deleteTripCategoryText({ name: "Food", transactions, planned }, "Portugal Trip")).toBe(text);
  });
});
