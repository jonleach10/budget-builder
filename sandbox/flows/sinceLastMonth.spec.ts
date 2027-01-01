import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { accountId, addRows, monthsAgo, sql, takeRowsOut, USER } from "./ownerRows.ts";
import { expect, test, type Locator, type Page } from "./test.ts";
import { expectNoSidewaysScroll, shotName, WIDTHS } from "./widths.ts";

/**
 * OVR-08 and OVR-09: how much Combined's Spent changed since last month, and what the
 * euro rate did. The seed has one rate for every day, and no German row that counts, so
 * the rows are this file's own, each with its own rate. They go straight into the
 * sandbox's database and come out again. OVR-08's are in months long before the seed's.
 */

const id = (last: string) => `00000000-0000-4000-8000-00000000${last}`;
const ROWS = ["f0a1", "f0a2", "f0a3", "f0a4", "f0a5", "f0a6", "f0a7", "f0a8", "f0a9", "f0aa"].map(id);

const CARD = "2222";
const GERMAN = "3333";

const OLD_MONTHS = [55, 54, 53, 52, 51].map(monthsAgo);
const [FIRST, SECOND, THIRD, FOURTH, FIFTH] = OLD_MONTHS;
const [LAST, NOW] = [monthsAgo(1), monthsAgo(0)];

/** Combined needs the rate on the first of its month, and the seed's rates start later. */
const RATES_OF_MONTHS = `user_id = ${USER} and rate_date in (${OLD_MONTHS
  .map((month) => `'${month}-01'`)
  .join(", ")})`;

/** Such as "October", as the card names a month beside its year. */
function named(month: string): string {
  return new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-US", {
    month: "long",
    timeZone: "UTC",
  });
}

const setCountries = (countries: "us-only" | "us-and-germany") =>
  sql(`update public.settings set countries = '${countries}' where user_id = ${USER}`);

let hiddenHere: string[] = [];

/**
 * Other flows type some of the seed's German rows, which all have one rate. Those would
 * move the averages of the newest months, so they're hidden while OVR-09 runs.
 */
function hideGermanSpending(): void {
  const found = sql(`
    update public.transactions set hidden = true
    where account_id in (${accountId(GERMAN)}, ${accountId("5555")}) and not hidden
      and type in ('spending', 'split') and posted_on >= '${LAST}-01'
    returning id`);
  hiddenHere = found === "" ? [] : found.split("\n");
}

function showHiddenAgain(): void {
  if (hiddenHere.length === 0) return;
  const ids = hiddenHere.map((row) => `'${row}'`).join(", ");
  sql(`update public.transactions set hidden = false where id in (${ids})`);
  hiddenHere = [];
}

function takeAllOut(): void {
  setCountries("us-and-germany");
  showHiddenAgain();
  takeRowsOut(ROWS);
  sql(`delete from public.fx_rates where ${RATES_OF_MONTHS}`);
}

/** Two months with euros at 1.11 and then 1.052, two with dollars alone, and one with euros alone. */
function addOldMonths(): void {
  const shop = (row: string, month: string, minor: number) => ({
    id: row,
    lastFour: CARD,
    postedOn: `${month}-03`,
    minor,
    description: "SAMPLE FLOW SHOP",
    category: "Shopping",
  });
  const rent = { lastFour: GERMAN, description: "MUSTER FLOW MIETE", category: "Housing" };
  addRows([
    shop(ROWS[0], FIRST, -214_550),
    { ...rent, id: ROWS[1], postedOn: `${FIRST}-08`, minor: -118_000, euro: { rate: "1.11", baseMinor: -130_980 } },
    // It has no type, so it isn't counted.
    {
      id: ROWS[2],
      lastFour: GERMAN,
      postedOn: `${FIRST}-09`,
      minor: -5_000,
      description: "MUSTER FLOW LADEN",
      euro: { rate: "1.11", baseMinor: -5_550 },
    },
    shop(ROWS[3], SECOND, -201_320),
    { ...rent, id: ROWS[4], postedOn: `${SECOND}-08`, minor: -124_500, euro: { rate: "1.052", baseMinor: -130_974 } },
    shop(ROWS[5], THIRD, -210_000),
    shop(ROWS[6], FOURTH, -202_535),
    { ...rent, id: ROWS[9], postedOn: `${FIFTH}-08`, minor: -90_000, euro: { rate: "1.08", baseMinor: -97_200 } },
  ]);
  const rates = OLD_MONTHS.map((month) => `(${USER}, '${month}-01', 'EUR', 'USD', '1.10')`);
  sql(`insert into public.fx_rates (user_id, rate_date, base, quote, rate) values ${rates.join(", ")}`);
}

/** €100.00 in each month, at 1.10 and then 1.05, and no other German row that counts. */
function addNewestMonths(): void {
  hideGermanSpending();
  const market = { lastFour: GERMAN, minor: -10_000, description: "MUSTER FLOW MARKT", category: "Groceries" };
  addRows([
    { ...market, id: ROWS[7], postedOn: `${LAST}-15`, euro: { rate: "1.10", baseMinor: -11_000 } },
    { ...market, id: ROWS[8], postedOn: `${NOW}-01`, euro: { rate: "1.05", baseMinor: -10_500 } },
  ]);
}

test.beforeEach(takeAllOut);
test.afterEach(takeAllOut);

/** Only on request, for a PR's Proof. */
async function picture(page: Page, name: string): Promise<void> {
  const folder = process.env.SANDBOX_SHOT_DIR;
  if (!folder) return;
  mkdirSync(folder, { recursive: true });
  // Next's dev badge floats over the page, and it isn't part of the app.
  await page.addStyleTag({ content: "nextjs-portal { display: none; }" });
  await page.screenshot({ path: join(folder, `${name}.png`), animations: "disabled", fullPage: true });
}

/** Waits for the page to go quiet, because a click before React attaches is lost. */
async function openCombined(page: Page, month: string): Promise<string> {
  const reply = await page.goto(`/?month=${month}&view=combined`, { waitUntil: "networkidle" });
  await expect(page.getByRole("region", { name: "Month summary" })).toBeVisible();
  return (await reply?.text()) ?? "";
}

const cardOf = (page: Page): Locator => page.getByRole("region", { name: "Since last month" });
const linesOf = (page: Page): Locator => cardOf(page).getByRole("listitem");

async function expectSpent(page: Page, amount: string): Promise<void> {
  const summary = page.getByRole("region", { name: "Month summary" });
  await expect(summary.getByText("Spent", { exact: true }).locator("..")).toContainText(amount);
}

for (const width of WIDTHS) {
  test.describe(`on a ${width.name}`, () => {
    test.use({ viewport: width.viewport });

    test("OVR-08 the change in Spent is split into US, Germany and the euro rate", async ({ page }) => {
      addOldMonths();
      const [first, second, third, fourth, fifth] = [FIRST, SECOND, THIRD, FOURTH, FIFTH].map(named);
      const card = cardOf(page);

      await openCombined(page, SECOND);
      await expectSpent(page, "$3,322.94");
      await expect(card).toContainText(
        `-$132.36Spent is lower than in ${first}, when it was $3,455.30.`,
      );
      await expect(linesOf(page)).toHaveText([
        "US spending-$132.30",
        `Germany spendingPriced at ${first}'s average rate+$72.15`,
        `Currency effectThe euro averaged $1.0520 in ${second} and $1.1100 in ${first}.-$72.21`,
      ]);
      await expect(card).toContainText(
        `The euro cost fewer dollars than in ${first}, which lowered Spent by $72.21.`,
      );
      await expect(card).toContainText(`1 row in ${first} needs review and isn't counted.`);
      await expect(card).not.toContainText("so far");
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("ovr-08-moved", width));

      const views = page.getByRole("navigation", { name: "Budget view" });
      for (const view of ["Germany", "US"]) {
        await views.getByRole("link", { name: view, exact: true }).click();
        await expect(views.getByRole("link", { name: view, exact: true })).toHaveAttribute("aria-current", "page");
        await expect(card).toHaveCount(0);
      }
      await views.getByRole("link", { name: "Combined" }).click();
      await expect(card).toBeVisible();

      // No German row this month, so there's nothing for the rate to change.
      await page.getByRole("link", { name: "Next month" }).click();
      await expect(card).toContainText("-$1,222.94Spent is lower");
      await expect(linesOf(page)).toHaveText([
        "US spending+$86.80",
        `Germany spendingPriced at ${second}'s average rate-$1,309.74`,
        `Currency effectNo Germany spending is counted in ${third}, so the rate had nothing to change.$0.00`,
      ]);
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("ovr-08-no-euros", width));

      // None in either month, so one line would only repeat the change.
      await page.getByRole("link", { name: "Next month" }).click();
      await expect(card).toContainText("-$74.65Spent is lower");
      await expect(linesOf(page)).toHaveCount(0);
      await expect(card).toContainText(
        "No Germany spending is counted in either month, so all of it is US spending.",
      );
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("ovr-08-us-alone", width));

      // No US row this month and no German one last month, as if each wasn't imported yet.
      await page.getByRole("link", { name: "Next month" }).click();
      await expect(card).toContainText("-$1,053.35Spent is lower");
      await expect(linesOf(page)).toHaveText([
        "US spending-$2,025.35",
        `Germany spendingPriced at ${fifth}'s rates+$972.00`,
        `Currency effectNo Germany spending is counted in ${fourth}, so there's no rate to compare with.$0.00`,
      ]);
      await expect(card).toContainText(`No US spending is counted in ${fifth}.`);
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("ovr-08-one-country", width));

      await openCombined(page, FIRST);
      await expect(card).toContainText(
        `No spending is counted in ${named(monthsAgo(56))}, so there's nothing to compare.`,
      );
      await expect(card).not.toContainText("$");
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("ovr-08-nothing", width));
    });

    test("OVR-09 the month in progress says so far, and US Only has no comparison", async ({ page }) => {
      addNewestMonths();
      const [last, now] = [LAST, NOW].map(named);
      const card = cardOf(page);

      await openCombined(page, NOW);
      await expect(card).toContainText(
        `${now} isn't over, so its spending so far is compared with all of ${last}.`,
      );
      await expect(card).toContainText(`Spent so far is`);
      // The seed decides the US line, so only the German ones are checked.
      await expect(linesOf(page)).toHaveCount(3);
      await expect(linesOf(page).nth(1)).toHaveText(`Germany spendingPriced at ${last}'s average rate$0.00`);
      await expect(linesOf(page).nth(2)).toHaveText(
        `Currency effectThe euro averaged $1.0500 in ${now} and $1.1000 in ${last}.-$5.00`,
      );
      await expect(card).toContainText(new RegExp(`\\d+ rows in ${last} need review and aren't counted\\.`));
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("ovr-09-so-far", width));

      setCountries("us-only");
      const sent = await openCombined(page, NOW);
      await expect(card).toHaveCount(0);
      await expect(page.locator("body")).not.toContainText(/Germany|Commerzbank|Combined|€|\bEUR\b|\beuro\b/);
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("ovr-09-us-only", width));
      // Development adds what the server read to its replies, for its own tools.
      if (process.env.SANDBOX_MODE === "production") {
        expect(sent).toContain("Month summary");
        expect(sent, "the page's data").not.toMatch(/Since last month|Currency effect|1\.0500/i);
      }
    });
  });
}
