import { describe, expect, it } from "vitest";
import { readOverviewViews } from "@/features/budget/readScreens";
import { MONTHS } from "./settings";
import { demoDay, startDemo, startTables } from "./startDemo";

const report = (failure: unknown) => {
  throw failure;
};

describe("the demo's start", () => {
  it("is the same for the same day", async () => {
    expect((await startTables("2027-01-20")).rows).toEqual((await startTables("2027-01-20")).rows);
  });

  it.each([
    ["the first day of a year", "2027-01-01", "2026-12-31"],
    ["the last day of the same month", "2027-01-31", "2026-12-31"],
    ["the first day after a short month", "2027-03-01", "2027-02-28"],
    ["the last day after a leap month", "2028-03-31", "2028-02-29"],
  ])("on %s is the end of the month before, with no row still to come", async (_, visitorsDay, today) => {
    expect(demoDay(visitorsDay)).toBe(today);
    const { rows } = await startTables(today);
    const days = rows.transactions.map(({ posted_on }) => String(posted_on));
    const months = new Set(days.map((day) => day.slice(0, 7)));
    expect([...months].sort().at(-1)).toBe(today.slice(0, 7));
    expect(months.size).toBe(MONTHS);

    const typedIn = rows.savings_balances.map(({ balance_on }) => String(balance_on));
    expect(typedIn).toHaveLength(MONTHS);
    expect([...days, ...typedIn].filter((day) => day > today)).toEqual([]);
  });

  it("opens on a budget that's going well, in all three views, with a few rows to review", async () => {
    const { client, today } = await startDemo("2027-01-01");
    const month = today.slice(0, 7);
    const source = { connect: async () => client, report };
    const { views, screens } = await readOverviewViews(source, month, month, "us-and-germany");

    expect(views).toEqual(["us", "germany", "combined"]);
    expect(
      views.map((view) => {
        const screen = screens[view];
        if (screen?.status !== "ready") throw new Error(`${view} isn't ready`);
        return [screen.budgeted, screen.spent, screen.income, screen.savings.value, screen.budgetStatus];
      }),
    ).toEqual([
      ["$4,025.00", "$3,094.06", "$6,240.00", "$19,902.40", "Under budget"],
      ["€1,400.00", "€1,284.02", "€1,450.00", "€6,400.00", "Under budget"],
      ["$5,521.60", "$4,470.63", "$7,790.05", "$26,744.00", "Under budget"],
    ]);
    expect(screens.us).toMatchObject({ review: "8 rows need review and aren't in the budget totals." });
  });
});
