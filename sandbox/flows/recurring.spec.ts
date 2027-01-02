import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expectAccessible } from "./accessibilityScan.ts";
import { addRows, sql, takeRowsOut, USER } from "./ownerRows.ts";
import { expect, test, type Locator, type Page } from "./test.ts";
import { expectNoSidewaysScroll, openFromMenu, shotName, WIDTHS, type Width } from "./widths.ts";

/**
 * REC-01 to REC-06: the charges that come every month or every year. The rows are this
 * file's own, dated back from today, because what the page says of a charge depends on
 * the day. They go out after each test. The seed's own charges are on the page too, and
 * which of them depends on the day of the month, so nothing here counts those.
 */

const CARD = "2222";
/** The German savings account. The seed gives it no rows, so only these say how far it reaches. */
const GERMAN = "5555";

const PHONE_BILL = "SAMPLE FLOW PHONE";
const POWER = "SAMPLE FLOW POWER";
const COVER = "SAMPLE FLOW COVER";
const STREAM = "SAMPLE FLOW STREAM";
const DOMAINS = "SAMPLE FLOW DOMAINS";
const GYM = "SAMPLE FLOW GYM";
const MEALS = "SAMPLE FLOW MEALS";
const CLOUD = "SAMPLE FLOW CLOUD";
const GARAGE = "SAMPLE FLOW GARAGE";
const MOBILE = "MUSTER FLOW MOBILFUNK";
const CLUB = "MUSTER FLOW VEREIN";

type Charge = readonly [daysAgo: number, minor: number];
type Kind = { lastFour?: string; category?: string };

const MOST_ROWS = 30;
const IDS = Array.from(
  { length: MOST_ROWS },
  (_, index) => `00000000-0000-4000-8000-00000000e0${String(index).padStart(2, "0")}`,
);
let used = 0;

/** In UTC, as the app reads today. */
const daysAgo = (days: number) =>
  new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);

/** One merchant's charges, each amount positive. With no category, they have no type. */
function addCharges(name: string, charges: readonly Charge[], { lastFour = CARD, category }: Kind = {}): void {
  addRows(
    charges.map(([days, minor]) => {
      used += 1;
      return {
        id: IDS[used - 1],
        lastFour,
        postedOn: daysAgo(days),
        minor: -minor,
        description: name,
        category,
        euro: lastFour === GERMAN ? { rate: "1.08", baseMinor: -Math.round(minor * 1.08) } : undefined,
      };
    }),
  );
}

const setCountries = (countries: "us-only" | "us-and-germany") =>
  sql(`update public.settings set countries = '${countries}' where user_id = ${USER}`);

function takeOut(): void {
  setCountries("us-and-germany");
  takeRowsOut(IDS);
  used = 0;
}

test.beforeEach(() => {
  takeOut();
  // One payment yesterday, so the card's rows reach that far on any day of the month.
  addCharges("SAMPLE FLOW KIOSK", [[1, 500]], { category: "Shopping" });
});

test.afterEach(takeOut);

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
async function open(page: Page, view = "us"): Promise<void> {
  await page.goto(`/recurring?view=${view}`, { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { level: 1, name: "Recurring" })).toBeVisible();
  // A screen keeps its heading when its rows can't be read.
  await expect(page.getByText("can't be loaded")).toHaveCount(0);
}

/** Moves inside the app, so the pages it kept are the ones that show. */
async function goToRecurring(page: Page, width: Width): Promise<void> {
  if (width.name === "phone") await openFromMenu(page, "Recurring");
  else await page.getByRole("link", { name: "Recurring", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Recurring" })).toBeVisible();
}

const summary = (page: Page): Locator => page.getByRole("region", { name: "Recurring summary" });
const list = (page: Page): Locator => page.getByRole("region", { name: "Recurring Charges" });

// A table on a laptop and cards on a phone. The other one is hidden.
const lineOf = (inside: Locator, name: string): Locator =>
  inside.locator("tr, li").filter({ hasText: name }).filter({ visible: true });

/** The charges under one of the list's headings. */
const group = (page: Page, title: "Needs a Look" | "Recurring" | "Stopped", width: Width): Locator =>
  width.name === "phone"
    ? list(page).getByRole("list", { name: title, exact: true })
    : list(page)
        .locator("tbody")
        .filter({ has: page.locator("th[scope=rowgroup]", { hasText: new RegExp(`^${title}`) }) });

/** How many charges the total holds, and the total in cents. None shows no total at all. */
async function readTotal(page: Page): Promise<{ charges: number; minor: number }> {
  if (await page.getByText("No Recurring Charges Yet").isVisible()) return { charges: 0, minor: 0 };
  const text = await summary(page).innerText();
  const found = /([\d,]+) recurring charges?, (?:about )?\$([\d,]+)\.(\d\d) a year\./.exec(text);
  if (found === null) throw new Error("The summary has no total.");
  const [, charges, dollars, cents] = found;
  const digits = (shown: string) => Number(shown.replaceAll(",", ""));
  return { charges: digits(charges), minor: digits(`${dollars}${cents}`) };
}

for (const width of WIDTHS) {
  test.describe(`on a ${width.name}`, () => {
    test.use({ viewport: width.viewport });

    test("REC-01 the sidebar opens the page", async ({ page }) => {
      addCharges(PHONE_BILL, [[70, 4000], [40, 4000], [10, 4000]], { category: "Shopping" });
      await page.goto("/", { waitUntil: "networkidle" });

      await goToRecurring(page, width);

      await expect(page).toHaveURL(/\/recurring$/);
      await expect(lineOf(list(page), PHONE_BILL)).toHaveCount(1);
      if (width.name === "desktop") {
        await expect(page.getByRole("link", { name: "Recurring", exact: true })).toHaveAttribute("data-active", "true");
      }
      await expectNoSidewaysScroll(page);
    });

    test("REC-02 monthly and yearly charges add up to what they cost in a year", async ({ page }) => {
      await open(page);
      const before = await readTotal(page);

      addCharges(PHONE_BILL, [[70, 4000], [40, 4000], [10, 4000]], { category: "Shopping" });
      addCharges(POWER, [[68, 8000], [38, 10_000], [8, 9000]], { category: "Housing" });
      addCharges(COVER, [[400, 60_000], [35, 60_000]], { category: "Insurance" });
      await open(page);

      const rows = list(page);
      await expect(lineOf(rows, PHONE_BILL)).toContainText(/Monthly.*Sandbox Card · Ending 2222/);
      await expect(lineOf(rows, PHONE_BILL)).toContainText("$480.00");
      // Its amount moves, so its yearly cost is twelve times the mean of the three.
      await expect(lineOf(rows, POWER)).toContainText("about $1,080.00");
      await expect(lineOf(rows, POWER)).toContainText("Amount varies");
      await expect(lineOf(rows, COVER)).toContainText("Yearly");
      await expect(lineOf(rows, COVER)).toContainText("$600.00");
      await expect(summary(page)).toContainText("so the total is an estimate.");
      expect(await readTotal(page)).toEqual({ charges: before.charges + 3, minor: before.minor + 216_000 });

      // Shops with several visits a month.
      await expect(rows).not.toContainText("SAMPLE GROCER");
      await expect(rows).not.toContainText("SAMPLE COFFEE");
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("rec-02-list", width));
    });

    test("REC-03 Germany is in euros, Combined in USD, and US Only has neither", async ({ page }) => {
      addCharges(PHONE_BILL, [[70, 4000], [40, 4000], [10, 4000]], { category: "Shopping" });
      addCharges(MOBILE, [[70, 2000], [40, 2000], [10, 2000]], { lastFour: GERMAN, category: "Entertainment" });
      // Due about ten days ago, and the account's newest row is no newer than that.
      addCharges(CLUB, [[100, 1500], [70, 1500], [40, 1500]], { lastFour: GERMAN, category: "Entertainment" });
      await open(page);
      await expect(lineOf(list(page), PHONE_BILL)).toHaveCount(1);
      await expect(lineOf(list(page), MOBILE)).toHaveCount(0);

      const views = page.getByRole("navigation", { name: "Budget view" });
      await views.getByRole("link", { name: "Germany" }).click();
      await expect(page).toHaveURL(/\/recurring\?view=germany$/);
      await expect(lineOf(list(page), MOBILE)).toContainText("€240.00");
      await expect(lineOf(list(page), MOBILE)).toContainText("Sandbox Commerzbank Savings · Ending 5555");
      await expect(lineOf(list(page), CLUB)).toContainText("Not imported yet");
      await expect(lineOf(list(page), PHONE_BILL)).toHaveCount(0);
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("rec-03-germany", width));

      await views.getByRole("link", { name: "Combined" }).click();
      await expect(lineOf(list(page), MOBILE)).toContainText("$259.20€240.00");
      await expect(lineOf(list(page), PHONE_BILL)).toContainText("$480.00");
      await expect(summary(page)).toContainText("Euro charges are added in USD at the rate saved with each charge.");
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("rec-03-combined", width));
      await page.goBack();
      await expect(lineOf(list(page), MOBILE)).toContainText("€240.00");
      await expect(lineOf(list(page), PHONE_BILL)).toHaveCount(0);

      setCountries("us-only");
      const reply = await page.goto("/recurring?view=germany", { waitUntil: "networkidle" });
      await expect(lineOf(list(page), PHONE_BILL)).toHaveCount(1);
      await expect(views).toHaveCount(0);
      await expect(page.locator("body")).not.toContainText(/MUSTER|Commerzbank|Germany|Combined|€|\bEUR\b/);
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("rec-03-us-only", width));
      // Development adds what the server read to its replies, for its own tools.
      if (process.env.SANDBOX_MODE === "production") {
        const sent = (await reply?.text()) ?? "";
        expect(sent).toContain(PHONE_BILL);
        expect(sent, "the page's data").not.toContain("MUSTER");
      }
    });

    test("REC-04 a new price is flagged with the old one, and an old yearly change isn't", async ({ page }) => {
      addCharges(STREAM, [[70, 1199], [40, 1199], [10, 1399]], { category: "Entertainment" });
      addCharges(DOMAINS, [[420, 1700], [55, 1500]], { category: "Shopping" });
      await open(page);

      const flagged = lineOf(group(page, "Needs a Look", width), STREAM);
      await expect(flagged).toContainText("Price went from $11.99 to $13.99, up $2.00");
      await expect(flagged).toContainText("$167.88");
      await expect(lineOf(group(page, "Recurring", width), DOMAINS)).toContainText(
        "Price went from $17.00 to $15.00, down $2.00",
      );
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("rec-04-price", width));
    });

    test("REC-05 a missed charge counts, and one that stopped or has no type doesn't", async ({ page }) => {
      await open(page);
      const before = await readTotal(page);

      addCharges(GYM, [[105, 4200], [75, 4200], [45, 4200]], { category: "Health" });
      addCharges(MEALS, [[160, 6400], [130, 6400], [100, 6400]], { category: "Groceries" });
      addCharges(CLOUD, [[70, 300], [40, 300], [10, 300]]);
      // It missed the payment 40 days ago, and came again after it.
      addCharges(GARAGE, [[131, 2500], [101, 2500], [71, 2500], [10, 2500]], { category: "Housing" });
      await open(page);

      await expect(lineOf(group(page, "Needs a Look", width), GYM)).toContainText(/Expected .+, not charged/);
      await expect(lineOf(group(page, "Stopped", width), MEALS)).toContainText(/No charge since /);
      const cloud = lineOf(group(page, "Recurring", width), CLOUD);
      await expect(cloud).toContainText("Needs Review");
      await expect(cloud).toContainText("Not in the total");
      await expect(summary(page)).toContainText(/no type yet, so (it isn't|they aren't) counted\./);
      await expect(summary(page)).toContainText(/stopped charges? (isn't|aren't) counted\./);
      await expect(lineOf(group(page, "Recurring", width), GARAGE)).toContainText("$300.00");
      // The gym's $504.00 and the garage's $300.00.
      expect(await readTotal(page)).toEqual({ charges: before.charges + 2, minor: before.minor + 80_400 });
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("rec-05-missed", width));
      await expectAccessible(page, "Recurring, With Charges");
    });

    test("REC-06 a charge opens its rows, and an edit there changes the page", async ({ page }) => {
      addCharges(PHONE_BILL, [[70, 4000], [40, 4000], [10, 4000]], { category: "Shopping" });
      await open(page);
      await list(page).getByRole("link", { name: PHONE_BILL }).filter({ visible: true }).click();

      await expect(page.getByRole("heading", { level: 1, name: "Transactions" })).toBeVisible();
      await expect(page).toHaveURL(new RegExp(`/transactions\\?month=${daysAgo(10).slice(0, 7)}&account=`));
      const edit = page.getByRole("button", { name: `Edit ${PHONE_BILL}` });
      await expect(edit.first()).toBeVisible();
      await picture(page, shotName("rec-06-transactions", width));

      // Without its latest charge there are two, which is too few.
      await edit.first().click();
      const dialog = page.getByRole("dialog", { name: "Edit Row" });
      await dialog.getByLabel("Hide this row from totals").check();
      await dialog.getByRole("button", { name: "Save Row" }).click();
      await expect(dialog).toHaveCount(0);
      await goToRecurring(page, width);
      await expect(lineOf(page.getByRole("main"), PHONE_BILL)).toHaveCount(0);
      await expect(page.getByText("can't be loaded")).toHaveCount(0);
    });
  });
}
