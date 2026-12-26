import { describe, expect, it } from "vitest";
import {
  autoShare,
  partsText,
  rowsText,
  sortedOfCounted,
  splitLabel,
  type ShareRow,
} from "./autoShare";

function rows(
  count: number,
  row: Partial<ShareRow> = {},
): ShareRow[] {
  return Array.from({ length: count }, () => ({
    posted_on: "2026-11-10",
    type: "spending",
    category_source: "rule",
    ...row,
  }));
}

describe("autoShare", () => {
  it("lists 12 months, the current month and the 11 before it, newest first", () => {
    const share = autoShare([], "2026-11");

    expect(share.months.map(({ month }) => month)).toEqual([
      "2026-11",
      "2026-10",
      "2026-09",
      "2026-08",
      "2026-07",
      "2026-06",
      "2026-05",
      "2026-04",
      "2026-03",
      "2026-02",
      "2026-01",
      "2025-12",
    ]);
  });

  it("splits a month by rule, past category and bank type, rounding each part from the counts", () => {
    // 36 of 46 sorted: 25 by a rule, 8 by a past category, 3 by the bank type.
    const share = autoShare(
      [
        ...rows(25, { category_source: "rule" }),
        ...rows(8, { category_source: "history" }),
        ...rows(3, { category_source: "bank-type" }),
        ...rows(10, { category_source: "manual" }),
      ],
      "2026-11",
    );

    expect(share.months[0]).toEqual({
      month: "2026-11",
      counted: 46,
      sorted: 36,
      percents: { sorted: 78, rule: 54, pastCategory: 17, bankType: 7, manual: 22 },
    });
  });

  it("counts each row in the month it was posted", () => {
    const share = autoShare(
      [
        ...rows(2, { posted_on: "2026-11-01" }),
        ...rows(1, { posted_on: "2026-10-31", category_source: "manual" }),
        ...rows(1, { posted_on: "2025-12-01", category_source: "bank-type" }),
      ],
      "2026-11",
    );

    expect(share.months[0]).toMatchObject({ counted: 2, sorted: 2 });
    expect(share.months[1]).toMatchObject({
      counted: 1,
      sorted: 0,
      percents: { sorted: 0, manual: 100 },
    });
    expect(share.months[11]).toMatchObject({
      counted: 1,
      percents: { bankType: 100 },
    });
  });

  it("counts only Spending rows with a category", () => {
    const share = autoShare(
      [
        ...rows(1, { category_source: "rule" }),
        // Waiting for review: no type, or Spending with no category.
        ...rows(1, { type: null, category_source: null }),
        ...rows(1, { type: "spending", category_source: null }),
        // Not Spending, so never counted, whatever gave the type.
        ...rows(1, { type: "income", category_source: null }),
        ...rows(1, { type: "transfer", category_source: null }),
        ...rows(1, { type: "split", category_source: "manual" }),
      ],
      "2026-11",
    );

    expect(share.months[0]).toMatchObject({ counted: 1, sorted: 1 });
  });

  it("leaves out rows from before the 12 months or after the current month", () => {
    const share = autoShare(
      [
        ...rows(1, { posted_on: "2025-11-30" }),
        ...rows(1, { posted_on: "2026-12-01" }),
      ],
      "2026-11",
    );

    expect(share.months.every(({ counted }) => counted === 0)).toBe(true);
  });

  it("gives a month with nothing to count no percents, never 0%", () => {
    const share = autoShare(rows(3, { posted_on: "2026-10-05" }), "2026-11");

    expect(share.months[0]).toEqual({
      month: "2026-11",
      counted: 0,
      sorted: 0,
      percents: null,
    });
    expect(share.anyCounted).toBe(true);
  });

  it("says how many of the counted rows were sorted, and that the current month isn't over", () => {
    const [current, earlier] = autoShare(
      [
        ...rows(1, { posted_on: "2026-11-02" }),
        ...rows(1999, { posted_on: "2026-10-02" }),
        ...rows(1, { posted_on: "2026-10-03", category_source: "manual" }),
      ],
      "2026-11",
    ).months;

    expect(sortedOfCounted(current, true)).toBe("1 of 1 row so far");
    expect(sortedOfCounted(earlier, false)).toBe("1,999 of 2,000 rows");
    expect(rowsText(1)).toBe("1 row");
    expect(rowsText(2000)).toBe("2,000 rows");
  });

  it("names each part with its share, in the order the bar shows them", () => {
    const percents = { sorted: 78, rule: 54, pastCategory: 17, bankType: 7, manual: 22 };

    expect(partsText(percents)).toBe("Rule 54% · Past Category 17% · Bank Type 7%");
    expect(splitLabel("2026-11", percents)).toBe(
      "November 2026: rule 54%, past category 17%, bank type 7%, chosen by you 22%",
    );
  });

  it("says when no month has anything to count", () => {
    expect(autoShare([], "2026-11").anyCounted).toBe(false);
    expect(
      autoShare(rows(4, { type: "spending", category_source: null }), "2026-11")
        .anyCounted,
    ).toBe(false);
  });
});
