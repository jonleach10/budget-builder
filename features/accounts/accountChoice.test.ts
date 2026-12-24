import { describe, expect, it } from "vitest";
import { choiceHref, monthFields, withFrom, withTo } from "./accountChoice";
import type { PeriodChoice } from "./period";

function range(from: string, to: string): PeriodChoice {
  return { kind: "range", from, to };
}

/** An account with rows from July to September 2026, in November 2026. */
const PAGE = {
  span: { from: "2026-07", to: "2026-09" },
  thisMonth: "2026-11",
};

describe("choiceHref", () => {
  it("names the account and the range", () => {
    expect(
      choiceHref({ accountId: "acc-giro", period: range("2026-10", "2026-10") }),
    ).toBe("/accounts?account=acc-giro&from=2026-10&to=2026-10");
  });

  it("names All Months rather than its dates, which differ by account", () => {
    expect(choiceHref({ accountId: "acc-giro", period: { kind: "all" } })).toBe(
      "/accounts?account=acc-giro&period=all",
    );
  });
});

describe("monthFields", () => {
  it("offers every month from the first with rows to this month", () => {
    const fields = monthFields(PAGE, range("2026-08", "2026-10"));

    expect(fields.range).toEqual({ from: "2026-08", to: "2026-10" });
    expect(fields.months.map(({ month }) => month)).toEqual([
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
    ]);
    expect(fields.months[0]).toEqual({
      month: "2026-07",
      label: "July 2026",
      shortLabel: "Jul 2026",
    });
  });

  it("offers months after this one when the account has rows in them", () => {
    const fields = monthFields(
      { ...PAGE, span: { from: "2026-10", to: "2026-12" } },
      range("2026-10", "2026-10"),
    );

    expect(fields.months.map(({ month }) => month)).toEqual([
      "2026-10",
      "2026-11",
      "2026-12",
    ]);
  });

  it("shows the first and last months with rows for All Months", () => {
    expect(monthFields(PAGE, { kind: "all" }).range).toEqual({
      from: "2026-07",
      to: "2026-09",
    });
  });

  it("still offers the months chosen when they're outside the account's rows", () => {
    const fields = monthFields(PAGE, range("2024-01", "2024-02"));

    expect(fields.months.map(({ month }) => month).slice(0, 3)).toEqual([
      "2024-01",
      "2024-02",
      "2026-07",
    ]);
  });
});

describe("withFrom and withTo", () => {
  const SHOWN = { from: "2026-08", to: "2026-10" };

  it("changes one end and keeps the other", () => {
    expect(withFrom(SHOWN, "2026-07")).toEqual(range("2026-07", "2026-10"));
    expect(withTo(SHOWN, "2026-09")).toEqual(range("2026-08", "2026-09"));
  });

  it("moves To up when From is chosen after it, and From back when To is before it", () => {
    expect(withFrom(SHOWN, "2026-11")).toEqual(range("2026-11", "2026-11"));
    expect(withTo(SHOWN, "2026-07")).toEqual(range("2026-07", "2026-07"));
  });
});
