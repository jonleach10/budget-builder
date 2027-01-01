import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { addRows, monthsAgo, splitRow, sql, takeRowsOut, USER } from "./ownerRows.ts";
import { expect, test, type Locator, type Page } from "./test.ts";
import { expectNoSidewaysScroll, openFromMenu, shotName, WIDTHS, type Width } from "./widths.ts";

/**
 * TRP-11: several rows put in a trip at once, from Transactions. The rows are this
 * file's own, in one month long before the seed's. Rows and trips go out after each test.
 */

const MONTH = monthsAgo(45);

const id = (last: number) => `00000000-0000-4000-8000-00000000f${last}`;
const [SUPPLIES, MARKET, FUEL, KIOSK] = [id(101), id(102), id(103), id(104)];
const ADDED = [SUPPLIES, MARKET, FUEL, KIOSK];

const COAST = "Sample Coast Trip";
const CITY = "Sample City Trip";
const tripId = (name: string) =>
  `(select id from public.trips where user_id = ${USER} and name = '${name}')`;

/** As another tab would. */
const putIn = (row: string, trip: string | null) =>
  sql(`update public.transactions set trip_id = ${trip === null ? "null" : tripId(trip)}, trip_category_id = null
    where id = '${row}'`);

/** The seed has no trips, so every one is this file's. */
function takeOut(): void {
  takeRowsOut(ADDED);
  sql(`delete from public.trips where user_id = ${USER}`);
}

test.beforeEach(() => {
  takeOut();
  addRows([
    { id: SUPPLIES, lastFour: "2222", postedOn: `${MONTH}-12`, minor: -5_840, description: "SAMPLE CABIN SUPPLIES", category: "Shopping" },
    { id: KIOSK, lastFour: "2222", postedOn: `${MONTH}-10`, minor: -3_000, description: "SAMPLE PIER KIOSK" },
    { id: MARKET, lastFour: "1111", postedOn: `${MONTH}-08`, minor: -4_120, description: "SAMPLE HARBOR MARKET", category: "Groceries" },
    { id: FUEL, lastFour: "2222", postedOn: `${MONTH}-05`, minor: -5_200, description: "SAMPLE FUEL STOP", category: "Gas" },
  ]);
  splitRow(KIOSK, [["Snacks", -2_000, "Groceries"], ["Postcards", -1_000, null]]);
  sql(`insert into public.trips (user_id, name) values (${USER}, '${COAST}'), (${USER}, '${CITY}')`);
  sql(`insert into public.trip_categories (user_id, trip_id, name) values (${USER}, ${tripId(CITY)}, 'Errands')`);
  putIn(SUPPLIES, COAST);
});

test.afterEach(takeOut);

/** Only on request, for a PR's Proof. */
async function picture(page: Page, name: string): Promise<void> {
  const folder = process.env.SANDBOX_SHOT_DIR;
  if (!folder) return;
  mkdirSync(folder, { recursive: true });
  // Next's dev badge floats over the page, and it isn't part of the app.
  await page.addStyleTag({ content: "nextjs-portal { display: none; }" });
  await page.screenshot({ path: join(folder, `${name}.png`), animations: "disabled" });
}

/** Waits for the page to go quiet, because a click before React attaches is lost. */
async function open(page: Page, address: string, heading: string): Promise<void> {
  await page.goto(address, { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
  // A screen keeps its heading when its rows can't be read.
  await expect(page.getByText("can't be loaded"), address).toHaveCount(0);
}

const openTransactions = (page: Page) => open(page, `/transactions?month=${MONTH}`, "Transactions");

/** $58.40, $41.20, $52.00 and the kiosk's $20.00 of snacks, whatever trip they're in. */
async function expectMonthTotal(page: Page, width: Width): Promise<void> {
  await open(page, `/budget?month=${MONTH}&view=us`, "Budget");
  const totals =
    width.name === "phone"
      ? page.getByRole("region", { name: "Totals" })
      : page.getByRole("row", { name: /^Total/ });
  await expect(totals).toContainText("$171.60");
}

/** What each of the two trips spent, by the list, reached inside the app. */
async function expectSpent(page: Page, width: Width, coast: string, city: string): Promise<void> {
  if (width.name === "phone") await openFromMenu(page, "Trips");
  else await page.getByRole("link", { name: "Trips", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Trips" })).toBeVisible();
  // A table on a laptop and cards on a phone. The other one is hidden.
  const line = (name: string) =>
    page
      .getByRole("region", { name: "Trips" })
      .locator("tr, li")
      .filter({ hasText: name })
      .filter({ visible: true });
  await expect(line(COAST)).toContainText(coast);
  await expect(line(CITY)).toContainText(city);
}

const box = (page: Page, title: string): Locator =>
  page.getByRole("checkbox", { name: new RegExp(`^Select ${title} from `) });
const bar = (page: Page): Locator => page.getByRole("region", { name: "Selection" });
const notice = (page: Page): Locator => page.getByRole("main").getByRole("status");

/** At the end of the page, the bar is under the last row, not over it, and fits the screen. */
async function expectClearOfLastRow(page: Page): Promise<void> {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const last = page
    .getByRole("region", { name: "Transactions" })
    .locator("tr, li")
    .filter({ hasText: "SAMPLE FUEL STOP" })
    .filter({ visible: true });
  const [row, foot] = [await last.boundingBox(), await bar(page).boundingBox()];
  if (row === null || foot === null) throw new Error("Expected the last row and the bar.");
  // The page doesn't scroll for a bar that's fixed, so what's in it has to end on the screen.
  const [left, right] = await bar(page).evaluate((node) => {
    const edges = [node, ...node.querySelectorAll("*")].map((part) => part.getBoundingClientRect());
    return [Math.min(...edges.map((edge) => edge.left)), Math.max(...edges.map((edge) => edge.right))].map(Math.round);
  });
  expect(left, "the bar starts off the screen").toBeGreaterThanOrEqual(0);
  expect(right, "the bar ends off the screen").toBeLessThanOrEqual(page.viewportSize()?.width ?? 0);
  expect(row.y + row.height, "the bar covers the last row").toBeLessThanOrEqual(foot.y);
}

for (const width of WIDTHS) {
  test.describe(`on a ${width.name}`, () => {
    test.use({ viewport: width.viewport });

    test("TRP-11 several rows change their trips' totals at once, and not the month's", async ({ page }) => {
      await expectMonthTotal(page, width);
      await expectSpent(page, width, "$58.40", "$0.00");
      await openTransactions(page);
      await expect(bar(page)).toHaveCount(0);
      await expect(box(page, "SAMPLE PIER KIOSK")).toBeDisabled();
      await expect(box(page, "SAMPLE PIER KIOSK")).toHaveAccessibleName(/each part has its own trip\.$/);

      // Clear takes the selection away, and so does a look at another month.
      await box(page, "SAMPLE FUEL STOP").check();
      await expect(bar(page)).toContainText("1 row selected");
      await bar(page).getByRole("button", { name: "Clear" }).click();
      await expect(bar(page)).toHaveCount(0);
      await expect(box(page, "SAMPLE FUEL STOP")).not.toBeChecked();
      await box(page, "SAMPLE FUEL STOP").check();
      await page.getByRole("link", { name: "Previous month" }).click();
      await expect(page.getByRole("heading", { name: /^No rows in / })).toBeVisible();
      await page.getByRole("link", { name: "Next month" }).click();
      await expect(box(page, "SAMPLE FUEL STOP")).not.toBeChecked();
      await expect(bar(page)).toHaveCount(0);

      for (const title of ["SAMPLE CABIN SUPPLIES", "SAMPLE HARBOR MARKET", "SAMPLE FUEL STOP"]) {
        await box(page, title).check();
      }
      await expect(bar(page)).toContainText("3 rows selected");
      await expectNoSidewaysScroll(page);
      await expectClearOfLastRow(page);
      await picture(page, shotName("trp-11-selected", width));

      // A row that the search hides isn't counted, and is again once it shows.
      const search = page.getByRole("searchbox", { name: "Search this month" });
      await search.fill("SAMPLE FUEL");
      await expect(bar(page)).toContainText("1 row selected");
      await search.fill("");
      await expect(bar(page)).toContainText("3 rows selected");

      await bar(page).getByRole("button", { name: "Add to Trip..." }).click();
      const dialog = page.getByRole("dialog", { name: "Add 3 Rows to a Trip" });
      const trip = dialog.getByLabel("Trip", { exact: true });
      const category = dialog.getByLabel("Trip Category", { exact: true });
      const add = dialog.getByRole("button", { name: "Add to Trip" });
      await expect(dialog).toContainText(`Now in ${COAST}`);
      await expect(dialog).toContainText("$151.60");
      await expect(category).toBeDisabled();
      await expect(add).toBeDisabled();
      await trip.selectOption({ label: CITY });
      await expect(dialog).toContainText(`1 row is in another trip. Adding moves it to ${CITY}.`);
      await expect(category.locator("option:checked")).toHaveText("No Trip Category");
      await category.selectOption({ label: "Errands" });
      await expectNoSidewaysScroll(page);
      expect(
        await dialog.evaluate((node) => node.scrollWidth - node.clientWidth),
        "the dialog scrolls sideways",
      ).toBeLessThanOrEqual(0);
      await picture(page, shotName("trp-11-dialog", width));
      await add.click();

      await expect(dialog).toHaveCount(0);
      await expect(notice(page).filter({ hasText: `3 rows added to ${CITY}.` })).toBeVisible();
      // The notice takes the keyboard, and the empty bar doesn't take it back.
      await expect(notice(page).filter({ hasText: `3 rows added to ${CITY}.` })).toBeFocused();
      await expect(bar(page)).toHaveCount(0);
      await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(0);
      await picture(page, shotName("trp-11-added", width));
      expect(
        sql(`select count(*) from public.transactions as entry
          join public.trip_categories as category on category.id = entry.trip_category_id
          where category.name = 'Errands' and entry.trip_id = ${tripId(CITY)}`),
      ).toBe("3");
      await expectSpent(page, width, "$0.00", "$151.60");
      await expectMonthTotal(page, width);

      // Taken out by another tab while the dialog is open, a row isn't put back in a trip.
      await openTransactions(page);
      await box(page, "SAMPLE HARBOR MARKET").check();
      await box(page, "SAMPLE FUEL STOP").check();
      await bar(page).getByRole("button", { name: "Add to Trip..." }).click();
      const second = page.getByRole("dialog", { name: "Add 2 Rows to a Trip" });
      await expect(second).toContainText(`Now in ${CITY}`);
      putIn(MARKET, null);
      await second.getByLabel("Trip", { exact: true }).selectOption({ label: COAST });
      await second.getByRole("button", { name: "Add to Trip" }).click();
      await expect(second).toHaveCount(0);
      await expect(
        notice(page).filter({
          hasText: `1 row added to ${COAST}. 1 row wasn't added, because its trip has changed since you selected it.`,
        }),
      ).toBeVisible();
      await picture(page, shotName("trp-11-changed", width));
      await expectSpent(page, width, "$52.00", "$58.40");
      await expectMonthTotal(page, width);

      // Split by another tab, the only selected row takes the bar and its buttons with it. By the
      // keyboard, because in Safari a click leaves the focus on the bar, not on the button.
      await openTransactions(page);
      await box(page, "SAMPLE FUEL STOP").check();
      await bar(page).getByRole("button", { name: "Add to Trip..." }).press("Enter");
      const third = page.getByRole("dialog", { name: "Add 1 Row to a Trip" });
      await expect(third).toContainText(`Now in ${COAST}`);
      splitRow(FUEL, [["Fuel", -4_000, "Gas"], ["Coffee", -1_200, "Groceries"]]);
      await third.getByLabel("Trip", { exact: true }).selectOption({ label: CITY });
      await third.getByRole("button", { name: "Add to Trip" }).click();
      await expect(third).toContainText("it's split and each part has its own trip");
      await third.getByRole("button", { name: "Cancel" }).press("Enter");
      await expect(third).toHaveCount(0);
      await expect(bar(page)).toHaveCount(0);
      // The keyboard goes on from the foot of the list, not from the top of the page.
      const isOnBar = () => document.activeElement?.querySelector(":scope > div > [aria-live=polite]") != null;
      await expect.poll(() => page.evaluate(isOnBar)).toBe(true);
    });
  });
}
