import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { accountId, addRows, monthsAgo, sql, takeRowsOut } from "./ownerRows.ts";
import { shown, tileOf } from "./savings.ts";
import { expect, test, type Locator, type Page } from "./test.ts";
import { expectNoSidewaysScroll, shotName, WIDTHS, type Width } from "./widths.ts";

/**
 * OVR-07: the Savings and Brokerage chart, and Money Saved, in each view. The bank
 * gives Sandbox Savings a balance and gives Sandbox Commerzbank Savings none. The
 * rows no statement in the seed has go straight into the database, and come out again.
 */

const id = (last: string) => `00000000-0000-4000-8000-00000000${last}`;
const [BROKERAGE, GERMAN_DEPOSIT] = [id("f0f1"), id("f0f2")];
const ROWS = [BROKERAGE, GERMAN_DEPOSIT];

const LAST = monthsAgo(1);

/** Such as "October 2026", as the screens name a month. */
function named(month: string): string {
  return new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** Such as "December 1, 2025". */
function firstDayOf(month: string): string {
  const [name, year] = named(month).split(" ");
  return `${name} 1, ${year}`;
}

/** The app's 12 months end at the current month in UTC, which can still be last month's by this machine's calendar. */
function trendStart(): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1)).toISOString().slice(0, 7);
}

const START = firstDayOf(trendStart());

/** Where Combined's change starts: the first savings row's month, or the trend's own start when that's later. */
function changeStart(): string {
  const first = sql(`
    select min(posted_on) from public.transactions
    where account_id in (${accountId("4444")}, ${accountId("5555")})`).slice(0, 7);
  return firstDayOf(first > trendStart() ? first : trendStart());
}

/**
 * What the note says of the US balances. They go back to the seed's first month, or
 * further once another flow has imported an older row. The current month has one only
 * after its first row there.
 */
function savingsSentence(): string {
  const [first, last] = sql(`
    select min(posted_on) || ' ' || max(posted_on) from public.transactions
    where account_id = ${accountId("4444")} and balance_minor is not null`).split(" ");
  const from =
    first.slice(0, 7) <= trendStart()
      ? ""
      : ` from ${named(first.slice(0, 7))}, the first month with one for every savings account`;
  const known =
    last.slice(0, 7) >= new Date().toISOString().slice(0, 7)
      ? ""
      : ` They're complete up to ${shown(last)}. After that, an account with no newer balance counts at its last one.`;
  return `Savings shows month-end balances${from}.${known}`;
}

/** $500.00 into brokerage, and €100.00 into the German savings account at 1.08, both last month. */
function addMoves(): void {
  addRows([
    {
      id: BROKERAGE,
      lastFour: "1111",
      postedOn: `${LAST}-15`,
      minor: -50_000,
      description: "SAMPLE BROKERAGE",
    },
    {
      id: GERMAN_DEPOSIT,
      lastFour: "5555",
      postedOn: `${LAST}-16`,
      minor: 10_000,
      description: "MUSTER EINZAHLUNG",
      euro: { rate: "1.08", baseMinor: 10_800 },
    },
  ]);
  sql(`update public.transactions set type = 'saved' where id = '${BROKERAGE}'`);
}

test.beforeEach(() => takeRowsOut(ROWS));
test.afterEach(() => takeRowsOut(ROWS));

/** Only on request, for a PR's Proof. */
async function picture(page: Page, subject: Locator, name: string): Promise<void> {
  const folder = process.env.SANDBOX_SHOT_DIR;
  if (!folder) return;
  mkdirSync(folder, { recursive: true });
  // Next's dev badge floats over the page, and it isn't part of the app.
  await page.addStyleTag({ content: "nextjs-portal { display: none; }" });
  await subject.scrollIntoViewIfNeeded();
  await page.screenshot({ path: join(folder, `${name}.png`), animations: "disabled" });
}

/** Opens last month in the view, and gives the trend's card. */
async function openTrend(page: Page, view: string): Promise<Locator> {
  await page.goto(`/?month=${LAST}&view=${view}`, { waitUntil: "networkidle" });
  return page.getByRole("region", { name: "12-month trend" });
}

/** A month in the savings chart: its button names both lines' figures. */
const monthIn = (trend: Locator, month: string, figures: string) =>
  trend.getByRole("button", { name: `${named(month)}: ${figures}`, exact: true });

/** All four lines' figures, in a table on a laptop and cards on a phone. Gives last month's. */
async function expectFigures(trend: Locator, width: Width): Promise<Locator> {
  const name = "Income, Spending, Savings and Brokerage by month";
  const table = trend.getByRole(width.name === "phone" ? "list" : "table", { name, exact: true });
  await expect(table).toBeVisible();
  const month = table.locator("tr, li").filter({ hasText: named(LAST) });
  if (width.name === "phone") {
    await expect(month).toContainText("Savings$8,009.36Brokerage+$500.00");
  } else {
    await expect(table.getByRole("columnheader")).toHaveText(["Month", "Income", "Spending", "Savings", "Brokerage"]);
    await expect(month.getByRole("cell").nth(2)).toHaveText("$8,009.36");
    await expect(month.getByRole("cell").nth(3)).toHaveText("+$500.00");
  }
  // Only one of the two shows. The card hides what goes past its edge, and the page doesn't scroll for it.
  await expect(trend.getByRole(width.name === "phone" ? "table" : "list", { name, exact: true })).toHaveCount(0);
  const edge = await trend.evaluate((node) => node.getBoundingClientRect().right);
  const right = await month.getByText("+$500.00").evaluate((node) => node.getBoundingClientRect().right);
  expect(Math.round(right), "Brokerage is outside the card").toBeLessThanOrEqual(Math.round(edge));
  return month;
}

for (const width of WIDTHS) {
  test.describe(`on a ${width.name}`, () => {
    test.use({ viewport: width.viewport });

    test("OVR-07 savings and brokerage show over the year, in each view", async ({ page }) => {
      addMoves();

      // $1,003.12 more in the savings account, and $500.00 into brokerage.
      let trend = await openTrend(page, "us");
      // What it says after that depends on the day, as OVR-05 checks.
      await expect(tileOf(page, "Money Saved")).toContainText(
        "Money Saved$1,503.12Brokerage plus the change in savings accounts",
      );
      const usNote = trend.getByText(
        `${savingsSentence()} Brokerage shows money moved in since ${START}, not market value.`,
        { exact: true },
      );
      await expect(usNote).toBeVisible();
      await expect(monthIn(trend, monthsAgo(2), "savings $7,006.24, brokerage $0.00")).toBeVisible();
      const lastMonth = monthIn(trend, LAST, "savings $8,009.36, brokerage +$500.00");
      await lastMonth.hover();
      await expect(trend.getByText("+$500.00", { exact: true })).toBeVisible();
      await expectNoSidewaysScroll(page);
      await picture(page, lastMonth, shotName("ovr-07-us", width));

      await trend.getByRole("button", { name: "Show Table" }).click();
      const tableRow = await expectFigures(trend, width);
      await expect(usNote).toBeVisible();
      await expectNoSidewaysScroll(page);
      await picture(page, tableRow, shotName("ovr-07-table", width));

      // No balance to draw, so the line is the change. No Saved row, so there's one line.
      // The account's only row is last month's, so the line has nothing before it.
      trend = await openTrend(page, "germany");
      await expect(tileOf(page, "Money Saved")).toContainText("€100.00");
      await expect(
        trend.getByText(
          `Savings shows the change since ${firstDayOf(LAST)}, because Sandbox Commerzbank Savings has no balance yet.`,
          { exact: true },
        ),
      ).toBeVisible();
      await expect(monthIn(trend, monthsAgo(2), "savings no rows yet")).toBeVisible();
      await expect(monthIn(trend, LAST, "savings +€100.00")).toBeVisible();
      await expectNoSidewaysScroll(page);
      await picture(page, monthIn(trend, LAST, "savings +€100.00"), shotName("ovr-07-germany", width));

      // The German row at the $108.00 saved with it. The US has a balance and Germany doesn't.
      trend = await openTrend(page, "combined");
      await expect(tileOf(page, "Money Saved")).toContainText("$1,611.12");
      const start = changeStart();
      // Said once when both lines start together.
      const since = start === START ? "" : ` since ${START}`;
      const note = trend.getByText(
        `Savings shows the change since ${start}, because Germany has no balance yet. Brokerage shows money moved in${since}, not market value.`,
        { exact: true },
      );
      await expect(note).toBeVisible();
      await expectNoSidewaysScroll(page);
      await picture(page, note, shotName("ovr-07-combined", width));
    });
  });
}
