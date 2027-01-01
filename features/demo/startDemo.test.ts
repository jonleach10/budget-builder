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
    ["2027-01-01", "2027-01-20"],
    ["2027-02-28", "2027-02-28"],
    ["2028-02-29", "2028-02-29"],
    ["2027-12-31", "2027-12-31"],
  ])("on %s is %s, with rows in every month", async (visitorsDay, today) => {
    expect(demoDay(visitorsDay)).toBe(today);
    const { rows } = await startTables(today);
    const months = new Set(rows.transactions.map(({ posted_on }) => String(posted_on).slice(0, 7)));
    expect([...months].sort().at(-1)).toBe(today.slice(0, 7));
    expect(months.size).toBe(MONTHS);
    expect(rows.transactions.every(({ posted_on }) => String(posted_on) <= today)).toBe(true);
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
      ["$4,025.00", "$2,657.20", "$3,120.00", "$19,902.40", "Under budget"],
      ["€1,400.00", "€1,204.05", "€1,450.00", "€6,400.00", "Under budget"],
      ["$5,577.04", "$3,994.45", "$4,727.47", "$26,997.44", "Under budget"],
    ]);
    expect(screens.us).toMatchObject({ review: "4 rows need review and aren't in the budget totals." });
  });
});
