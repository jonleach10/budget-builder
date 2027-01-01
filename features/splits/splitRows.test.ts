import { describe, expect, it } from "vitest";
import { createBudget } from "@/features/budget/budget";
import { compareBudget } from "@/features/budget/compareBudget";
import {
  link,
  payment,
  reimbursement,
  type SampleRow,
} from "@/features/reimbursements/__fixtures__/linkedRows";
import { countRows } from "@/features/reimbursements/countedAmounts";
import { tripTotals } from "@/features/trips/tripTotals";
import { sumMinor } from "@/lib/money";
import { SplitError } from "./errors";
import { partsInPlace, type SplitPart } from "./splitRows";

/** A row the owner split. The bank's amount and saved USD amount stay on it. */
function splitRow(...args: Parameters<typeof payment>): SampleRow {
  return { ...payment(...args), type: "split", category: null };
}

function partsOf(
  row: SampleRow,
  parts: readonly [name: string | null, minor: number, category: string | null][],
): SplitPart[] {
  return parts.map(([name, minor, category], position) => ({
    id: `${row.id}-${position}`,
    transactionId: row.id,
    position,
    amount: { minor, currency: row.amount.currency },
    type: category === null ? "personal" : "spending",
    category,
    name,
  }));
}

function placed(rows: readonly SampleRow[], parts: readonly SplitPart[]) {
  return partsInPlace(countRows(rows, []), parts);
}

const apple = splitRow("apple", { postedOn: "2026-12-16", minor: -3796 });
const appleParts = partsOf(apple, [
  ["Cloud Storage 200 GB", -299, "Utilities & phone"],
  ["Musicbox Family", -1699, "Leisure & fitness"],
  ["Lingo Learn", -1299, "Education"],
  ["Sky Chart", -499, null],
]);

describe("partsInPlace", () => {
  it("puts the parts where the split row was, in their order", () => {
    const before = payment("coffee", { postedOn: "2026-12-18", minor: -650 });
    const after = payment("rent", { postedOn: "2026-12-15", minor: -185000 });

    const rows = placed([before, apple, after], [...appleParts].reverse());
    expect(
      rows.map(({ id, partId, partName, type, category, counted }) => [
        id, partId, partName, type, category, counted.minor,
      ]),
    ).toEqual([
      ["coffee", null, null, "spending", "Dining", -650],
      ["apple", "apple-0", "Cloud Storage 200 GB", "spending", "Utilities & phone", -299],
      ["apple", "apple-1", "Musicbox Family", "spending", "Leisure & fitness", -1699],
      ["apple", "apple-2", "Lingo Learn", "spending", "Education", -1299],
      ["apple", "apple-3", "Sky Chart", "personal", null, -499],
      ["rent", null, null, "spending", "Dining", -185000],
    ]);
  });

  it("gives each euro part its USD amount from a running total", () => {
    const row = splitRow("shop", { postedOn: "2026-12-16", minor: -3000, currency: "EUR", rate: "1.0837" });
    const parts = partsOf(row, [
      [null, -1000, "Groceries"],
      [null, -1000, "Shopping"],
      [null, -1000, "Dining"],
    ]);

    // Rounding each on its own would give 1084 three times, 1 over the saved 3251.
    expect(row.base.minor).toBe(-3251);
    expect(placed([row], parts).map(({ countedBase }) => countedBase)).toEqual(
      [-1084, -1083, -1084].map((minor) => ({ minor, currency: "USD" })),
    );
  });

  it("adds up to both saved amounts at any rate, money in included", () => {
    for (const rate of ["0.37", "0.90", "1.0837", "2.7183"]) {
      for (const sign of [-1, 1]) {
        for (let extra = 1; extra <= 40; extra += 1) {
          const sizes = [7, 1, extra, 333];
          const row = splitRow("shop", {
            postedOn: "2026-12-16",
            minor: sign * sumMinor(sizes),
            currency: "EUR",
            rate,
          });
          const rows = placed(
            [row],
            partsOf(row, sizes.map((size) => [null, sign * size, "Dining"])),
          );

          expect(sumMinor(rows.map(({ counted }) => counted.minor))).toBe(row.amount.minor);
          expect(sumMinor(rows.map(({ countedBase }) => countedBase.minor))).toBe(row.base.minor);
          // No part goes against the row, and none is negative zero.
          expect(rows.every(({ countedBase }) => Object.is(countedBase.minor, 0) || Math.sign(countedBase.minor) === sign)).toBe(true);
        }
      }
    }
  });

  it("keeps the saved USD amount even when it's off what the rate gives", () => {
    const row = {
      ...splitRow("shop", { postedOn: "2026-12-16", minor: -2000, currency: "EUR", rate: "1.08" }),
      base: { minor: -2161, currency: "USD" },
    };
    const rows = placed([row], partsOf(row, [[null, -1000, "Dining"], [null, -1000, "Shopping"]]));

    expect(rows.map(({ countedBase }) => countedBase.minor)).toEqual([-1081, -1080]);
  });

  it("shares amounts whose product is past what a number holds exactly", () => {
    // 2^52 euro cents at 1.5. The first part runs to 742.5 at the end, which
    // rounds away from zero to 743. Plain numbers lose the half and give 742.
    const row = splitRow("shop", { postedOn: "2026-12-16", minor: -4_503_599_627_370_496, currency: "EUR", rate: "1.5" });
    const parts = partsOf(row, [[null, -4_503_599_627_370_495, "Dining"], [null, -1, "Shopping"]]);

    expect(row.base.minor).toBe(-6_755_399_441_055_744);
    expect(placed([row], parts).map(({ countedBase }) => countedBase.minor)).toEqual([
      -6_755_399_441_055_743,
      -1,
    ]);
  });

  it("changes nothing when no row is split", () => {
    const rows = [
      payment("coffee", { postedOn: "2026-12-18", minor: -650 }),
      reimbursement("friend", { postedOn: "2026-12-19", minor: 300 }),
    ];

    expect(placed(rows, [])).toEqual(
      countRows(rows, []).map((row) => ({ ...row, partId: null, partName: null })),
    );
  });

  it("keeps a paid back payment's counted amount beside a split one", () => {
    const dinner = payment("dinner", { postedOn: "2026-12-10", minor: -20000 });
    const friend = reimbursement("friend", { postedOn: "2026-12-12", minor: 10000 });
    const counted = countRows([dinner, friend, apple], [link(friend, dinner, 10000)]);

    expect(
      partsInPlace(counted, appleParts).map((row) => row.counted.minor),
    ).toEqual([-10000, 0, -299, -1699, -1299, -499]);
  });

  it("ignores parts of rows that aren't here, such as another month's", () => {
    const coffee = payment("coffee", { postedOn: "2026-12-18", minor: -650 });

    expect(placed([coffee], appleParts)).toHaveLength(1);
  });

  it("counts a row that isn't split once, whatever parts name it", () => {
    const row = { ...apple, type: "spending", category: "Shopping" };

    expect(placed([row], appleParts).map(({ counted }) => counted.minor)).toEqual([-3796]);
  });

  it.each([
    ["has no parts", []],
    ["has one part", partsOf(apple, [[null, -3796, "Dining"]])],
    ["is off by a cent", partsOf(apple, [[null, -3000, "Dining"], [null, -795, "Shopping"]])],
    ["has a part against its sign", partsOf(apple, [[null, -4000, "Dining"], [null, 204, "Shopping"]])],
  ])("refuses a split row that %s, naming no figure", (_name, parts) => {
    expect.assertions(3);
    try {
      placed([apple], parts);
    } catch (error) {
      expect(error).toBeInstanceOf(SplitError);
      expect(error).toHaveProperty("code", "bad-split");
      expect(String(error)).not.toMatch(/\d|apple/);
    }
  });

  it("refuses a part in another currency", () => {
    const parts = appleParts.map((part) => ({
      ...part,
      amount: { ...part.amount, currency: "EUR" },
    }));

    expect(() => placed([apple], parts)).toThrow(
      expect.objectContaining({ code: "currency-mismatch" }),
    );
  });
});

describe("figures with a split row", () => {
  /** December's US figures, by the existing compareBudget. */
  function december(rows: ReturnType<typeof placed>) {
    const { categories } = compareBudget(
      createBudget("2026-12", "US", {}),
      rows
        .filter(({ type, hidden }) => type === "spending" && !hidden)
        .map(({ postedOn, category, countedBase }) => ({ postedOn, category, amount: countedBase })),
    );
    return Object.fromEntries(categories.map(({ category, spent }) => [category, spent]));
  }

  it("counts each Spending part in its category, in the bank row's month", () => {
    expect(december(placed([apple], appleParts))).toEqual({
      "Utilities & phone": 299,
      "Leisure & fitness": 1699,
      Education: 1299,
    });
  });

  it("puts a Personal part in the Personal total", () => {
    const personal = placed([apple], appleParts).filter(({ type }) => type === "personal");

    expect(personal.map(({ counted }) => counted.minor)).toEqual([-499]);
  });

  it("takes a split refund off its parts' categories", () => {
    const refund = splitRow("refund", { postedOn: "2026-12-20", minor: 1998 });
    const parts = partsOf(refund, [
      [null, 299, "Utilities & phone"],
      [null, 1699, "Leisure & fitness"],
    ]);

    expect(december(placed([apple, refund], [...appleParts, ...parts]))).toEqual({
      "Utilities & phone": 0,
      "Leisure & fitness": 0,
      Education: 1299,
    });
  });

  it("hides every part with its row", () => {
    expect(december(placed([{ ...apple, hidden: true }], appleParts))).toEqual({});
  });

  it("is still one bank row, so a visit can be counted once", () => {
    const rows = placed([apple], appleParts);

    expect(rows).toHaveLength(4);
    expect(new Set(rows.map(({ id }) => id)).size).toBe(1);
  });

  it("counts in a trip through every part", () => {
    const inTrip = { ...apple, tripCategoryId: null, onShownAccount: true };
    const rows = partsInPlace(countRows([inTrip], []), appleParts);

    // Sky Chart is Personal, so it's listed and not in the total.
    expect(tripTotals({ rows, categories: [] })).toMatchObject({
      total: 3297,
      notInTotal: { rows: 0, parts: 1 },
    });
  });

  it("leaves a row that isn't split a whole row in a trip", () => {
    const personal = { ...apple, type: "personal", tripCategoryId: null, onShownAccount: true };
    const rows = partsInPlace(countRows([personal], []), []);

    expect(rows).toMatchObject([{ partId: null }]);
    expect(tripTotals({ rows, categories: [] }).notInTotal).toEqual({ rows: 1, parts: 0 });
  });
});
