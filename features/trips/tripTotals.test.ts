import { describe, expect, it } from "vitest";
import { BudgetError } from "@/features/budget/errors";
import {
  link,
  monthFigures,
  payment,
  reimbursement,
  type SampleRow,
} from "@/features/reimbursements/__fixtures__/linkedRows";
import {
  countRows,
  type ReimbursementLink,
} from "@/features/reimbursements/countedAmounts";
import { TripError } from "./errors";
import { tripTotals, type TripCategory } from "./tripTotals";

/** A trip's rows, counted, each in the trip category named for its ID, if any. */
function tripRows(
  rows: readonly SampleRow[],
  links: readonly ReimbursementLink[] = [],
  tripCategoryIds: Readonly<Record<string, string>> = {},
) {
  return countRows(rows, links).map((row) => ({
    ...row,
    tripCategoryId: tripCategoryIds[row.id] ?? null,
    onShownAccount: true,
  }));
}

const FLIGHTS: TripCategory = { id: "c-flights", name: "Flights", position: 0, plannedMinor: null };
const LODGING: TripCategory = { id: "c-lodging", name: "Lodging", position: 1, plannedMinor: null };
const FOOD: TripCategory = { id: "c-food", name: "Food", position: 2, plannedMinor: null };
const CATEGORIES = [FLIGHTS, LODGING, FOOD];
const PLANNED = [
  { ...FLIGHTS, plannedMinor: 70000 },
  { ...LODGING, plannedMinor: 60000 },
  { ...FOOD, plannedMinor: 20000 },
];

// The spec's example, across two months and both countries.
const flights = payment("flights", { postedOn: "2026-09-14", minor: -60000, category: "Travel" });
const hotel = payment("hotel", { postedOn: "2026-10-03", minor: -50000, currency: "EUR", rate: "1.08", category: "Travel" });
const dinner = payment("dinner", { postedOn: "2026-10-04", minor: -20000 });
const train = payment("train", { postedOn: "2026-10-05", minor: -4000, currency: "EUR", rate: "1.10", category: "Transport" });
const friend = reimbursement("friend", { postedOn: "2026-11-02", minor: 10000 });

const SPENDING = [flights, hotel, dinner, train];
const IN_CATEGORIES = { flights: "c-flights", hotel: "c-lodging", dinner: "c-food" };
const LINKS = [link(friend, dinner, 10000)];
const ROWS = tripRows(SPENDING, LINKS, IN_CATEGORIES);

describe("tripTotals", () => {
  it("adds up counted amounts across months and both countries, in USD", () => {
    expect(tripTotals({ rows: ROWS, categories: CATEGORIES }).total).toBe(128400);
  });

  it("gives each trip category its part, in position order, then rows with none", () => {
    const { byCategory } = tripTotals({ rows: ROWS, categories: [FOOD, FLIGHTS, LODGING] });

    expect(byCategory).toEqual([
      { categoryId: "c-flights", name: "Flights", spent: 60000, planned: null, left: null },
      { categoryId: "c-lodging", name: "Lodging", spent: 54000, planned: null, left: null },
      { categoryId: "c-food", name: "Food", spent: 10000, planned: null, left: null },
      { categoryId: null, name: null, spent: 4400, planned: null, left: null },
    ]);
  });

  it("gives each month the rows that posted in it, oldest month first", () => {
    const { byMonth } = tripTotals({ rows: [...ROWS].reverse(), categories: CATEGORIES });

    expect(byMonth).toEqual([
      { month: "2026-09", total: 60000, rows: 1, lineIds: ["flights"] },
      { month: "2026-10", total: 68400, rows: 3, lineIds: ["train", "dinner", "hotel"] },
    ]);
  });

  it("leaves the months' budgets counting the same rows", () => {
    const rows = [...SPENDING, friend];

    expect(monthFigures(rows, LINKS, "2026-10", "us").spending).toBe(10000);
    expect(monthFigures(rows, LINKS, "2026-10", "germany").spending).toBe(54000);
    expect(
      ["2026-09", "2026-10", "2026-11"].map(
        (month) => monthFigures(rows, LINKS, month).netSaved,
      ),
    ).toEqual([-60000, -68400, 0]);
  });

  it("counts a payment in full until its reimbursement is linked", () => {
    const rows = [...SPENDING, friend];

    expect(
      tripTotals({ rows: tripRows(SPENDING, [], IN_CATEGORIES), categories: CATEGORIES }).total,
    ).toBe(138400);
    expect(monthFigures(rows, [], "2026-10").spending).toBe(78400);
    expect(monthFigures(rows, [], "2026-11").income).toBe(10000);
  });

  it("takes the plan from the planned amounts that are set", () => {
    const trip = tripTotals({ rows: ROWS, categories: PLANNED });

    expect(trip).toMatchObject({ total: 128400, planned: 150000, left: 21600 });
    expect(trip.byCategory.map(({ planned, left }) => [planned, left])).toEqual([
      [70000, 10000],
      [60000, 6000],
      [20000, 10000],
      [null, null],
    ]);
  });

  it("gives a plan for some trip categories, and can go past it", () => {
    const trip = tripTotals({
      rows: ROWS,
      categories: [{ ...FLIGHTS, plannedMinor: 50000 }, LODGING, FOOD],
    });

    expect(trip).toMatchObject({ planned: 50000, left: -78400 });
    expect(trip.byCategory.slice(0, 2)).toMatchObject([
      { planned: 50000, left: -10000 },
      { planned: null, left: null },
    ]);
  });

  it("keeps a planned amount of zero apart from none", () => {
    const trip = tripTotals({ rows: [], categories: [{ ...FOOD, plannedMinor: 0 }] });

    expect(trip).toMatchObject({ planned: 0, left: 0 });
  });

  it("gives no plan when no planned amount is set", () => {
    expect(tripTotals({ rows: ROWS, categories: CATEGORIES })).toMatchObject({
      planned: null,
      left: null,
    });
  });

  it("gives a trip with no rows zero, with each of its trip categories at zero", () => {
    expect(tripTotals({ rows: [], categories: [FOOD] })).toEqual({
      total: 0,
      planned: null,
      left: null,
      byCategory: [{ categoryId: "c-food", name: "Food", spent: 0, planned: null, left: null }],
      byMonth: [],
      rows: 0, countedRows: 0, notInTotal: { rows: 0, parts: 0 },
      onHiddenAccounts: 0,
    });
  });

  it("lets a refund take a trip category or a month below zero", () => {
    const refund = payment("refund", { postedOn: "2026-12-01", minor: 2500 });
    const trip = tripTotals({
      rows: tripRows([dinner, refund], [], { refund: "c-food" }),
      categories: [FOOD],
    });

    expect(trip.total).toBe(17500);
    expect(trip.byCategory).toMatchObject([{ spent: -2500 }, { spent: 20000 }]);
    expect(trip.byMonth[1]).toMatchObject({ month: "2026-12", total: -2500 });
  });

  it.each<[string, Partial<SampleRow>]>([
    ["with no type", { type: null, category: null }],
    ["that's Spending with no category", { category: null }],
    ["that became Personal", { type: "personal", category: null }],
    ["that became a reimbursement", { type: "reimbursement", category: null }],
  ])("lists a row %s and leaves it out of the total", (_name, change) => {
    const alone = { ...dinner, ...change, postedOn: "2026-12-04" };
    const trip = tripTotals({
      rows: tripRows([flights, alone]),
      categories: [],
    });

    expect(trip).toMatchObject({ total: 60000, notInTotal: { rows: 1, parts: 0 } });
    expect(trip.byMonth).toEqual([
      { month: "2026-09", total: 60000, rows: 1, lineIds: ["flights"] },
      { month: "2026-12", total: 0, rows: 1, lineIds: ["dinner"] },
    ]);
  });

  it("has no line for rows without a trip category when none of them counts", () => {
    const personal = { ...dinner, type: "personal", category: null };

    expect(
      tripTotals({ rows: tripRows([personal]), categories: [] }).byCategory,
    ).toEqual([]);
  });

  it("leaves a hidden row out of every list and count", () => {
    const [hidden] = tripRows([{ ...dinner, hidden: true }]);

    for (const onShownAccount of [true, false]) {
      expect(
        tripTotals({ rows: [{ ...hidden, onShownAccount }], categories: [] }),
      ).toMatchObject({ total: 0, byMonth: [], rows: 0, onHiddenAccounts: 0 });
    }
  });

  describe("with the parts of a split row", () => {
    const [bill] = tripRows([{ ...dinner, postedOn: "2026-10-04" }]);
    const part = (partId: string, minor: number, change = {}) => ({
      ...bill,
      partId,
      countedBase: { minor, currency: "USD" },
      ...change,
    });
    const snack = part("snack", -1500);
    const drinks = part("drinks", -2500);
    const gift = part("gift", -1000, { type: "personal", category: null });

    it("adds up each part, and counts one row", () => {
      const trip = tripTotals({ rows: [snack, drinks], categories: [] });

      expect(trip).toMatchObject({ total: 4000, rows: 1, countedRows: 1 });
      expect(trip.byMonth).toEqual([
        { month: "2026-10", total: 4000, rows: 1, lineIds: ["snack", "drinks"] },
      ]);
    });

    it("says that a part isn't in the total, not its row, which another part is", () => {
      expect(tripTotals({ rows: [snack, gift], categories: [] })).toMatchObject({
        total: 1500,
        rows: 1,
        countedRows: 1,
        notInTotal: { rows: 0, parts: 1 },
      });
    });

    it("counts one row on a hidden account, however many parts it has", () => {
      const hidden = [snack, drinks].map((row) => ({ ...row, onShownAccount: false }));

      expect(tripTotals({ rows: hidden, categories: [] })).toMatchObject({
        total: 0,
        rows: 0,
        onHiddenAccounts: 1,
      });
    });
  });

  it("only counts the rows on hidden accounts, as US Only does with German ones", () => {
    const usOnly = ROWS.map((row) => ({ ...row, onShownAccount: row.country === "US" }));
    const trip = tripTotals({ rows: usOnly, categories: PLANNED });

    expect(trip).toMatchObject({
      total: 70000,
      planned: 150000,
      left: 80000,
      rows: 2, countedRows: 2, notInTotal: { rows: 0, parts: 0 },
      onHiddenAccounts: 2,
    });
    expect(trip.byCategory.map(({ spent }) => spent)).toEqual([60000, 0, 10000]);
    expect(trip.byMonth.map(({ lineIds }) => lineIds)).toEqual([["flights"], ["dinner"]]);
  });

  it("refuses a trip category that isn't the trip's, naming none", () => {
    expect.assertions(3);
    try {
      tripTotals({ rows: ROWS, categories: [FLIGHTS, LODGING] });
    } catch (error) {
      expect(error).toBeInstanceOf(TripError);
      expect(error).toHaveProperty("code", "unknown-trip-category");
      expect(String(error)).not.toMatch(/c-food|dinner|\d/);
    }
  });

  it("refuses an amount that isn't in USD", () => {
    const [row] = tripRows([hotel]);

    expect(() =>
      tripTotals({ rows: [{ ...row, countedBase: row.counted }], categories: [] }),
    ).toThrow(TripError);
  });

  it("refuses a posted date it can't read, so no row drops out", () => {
    expect(() =>
      tripTotals({ rows: tripRows([{ ...dinner, postedOn: "2026-10-32" }]), categories: [] }),
    ).toThrow(BudgetError);
  });
});

describe("a trip's total when money comes back", () => {
  const october = payment("october", { postedOn: "2026-10-05", minor: -12000 });
  const november = payment("november", { postedOn: "2026-11-06", minor: -8000 });
  const late = payment("late", { postedOn: "2026-10-28", minor: -20000 });
  const big = payment("big", { postedOn: "2026-10-10", minor: -30000 });
  const trip = [
    payment("a", { postedOn: "2026-09-14", minor: -60000 }),
    payment("b", { postedOn: "2026-10-03", minor: -40000 }),
    payment("c", { postedOn: "2026-10-04", minor: -20000 }),
  ];
  const back = (minor: number) =>
    reimbursement("back", { postedOn: "2026-11-20", minor });

  it.each<[string, SampleRow[], ReimbursementLink[], number]>([
    ["a $200 payment with nothing back yet", [late], [], 20000],
    ["a $200 payment with $100 back", [late], [link(back(10000), late, 10000)], 10000],
    ["two reimbursements for one payment", [big], [link(back(10000), big, 10000), link({ ...back(10000), id: "more" }, big, 10000)], 10000],
    ["one reimbursement for two payments", [october, november], [link(back(15000), october, 9000), link(back(15000), november, 6000)], 5000],
    ["a reimbursement larger than its payment", [late], [link(back(25000), late, 20000)], 0],
    ["half of a whole trip back", trip, [30000, 20000, 10000].map((part, index) => link(back(60000), trip[index], part)), 60000],
  ])("with %s", (_name, rows, links, total) => {
    expect(tripTotals({ rows: tripRows(rows, links), categories: [] }).total).toBe(total);
  });
});
