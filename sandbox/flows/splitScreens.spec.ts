import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { pageNotice } from "./notice.ts";
import { accountId, addRows, monthsAgo, splitRow, sql, takeRowsOut, USER } from "./ownerRows.ts";
import { expect, test, type Locator, type Page, type Response } from "./test.ts";
import { DESKTOP, expectNoSidewaysScroll, shotName, WIDTHS } from "./widths.ts";

/**
 * SPL-03 to SPL-08: what every screen shows of a split charge. The rows and their
 * parts go straight into the sandbox's database, in a month long before the seed's.
 * The Split form has its own flows, in splitForm.spec.ts.
 */

const BILL = "00000000-0000-4000-8000-00000000f071";
const COFFEE = "00000000-0000-4000-8000-00000000f072";
const SHOP = "00000000-0000-4000-8000-00000000f073";
/** Its text is only a removed number, so it has no merchant. SPL-08 adds it. */
const NUMBER = "00000000-0000-4000-8000-00000000f074";
const ADDED = [BILL, COFFEE, SHOP, NUMBER];

const BILL_PARTS = [
  ["Cloud Storage", -299, "Housing"],
  ["Family Music", -1_699, "Entertainment"],
  ["Language Lessons", -1_299, "Health"],
  [null, -499, null],
] as const;

const MONTH = monthsAgo(38);
/** Combined needs the rate on the first of its month, and the seed's rates start later. */
const RATE_OF_MONTH = `user_id = ${USER} and rate_date = '${MONTH}-01'`;

const setCountries = (countries: "us-only" | "us-and-germany") =>
  sql(`update public.settings set countries = '${countries}' where user_id = ${USER}`);

test.beforeEach(() => {
  takeRowsOut(ADDED);
  addRows([
    { id: BILL, lastFour: "1111", postedOn: `${MONTH}-16`, minor: -3_796, description: "SAMPLE APP STORE" },
    { id: COFFEE, lastFour: "1111", postedOn: `${MONTH}-18`, minor: -650, description: "SAMPLE COFFEE CART", category: "Dining" },
    { id: SHOP, lastFour: "3333", postedOn: `${MONTH}-10`, minor: -3_000, description: "MUSTER LADEN", euro: { rate: "1.0837", baseMinor: -3_251 } },
  ]);
  splitRow(BILL, BILL_PARTS);
  splitRow(SHOP, [
    ["MUSTER SEIFE", -1_000, "Groceries"],
    ["MUSTER SOCKEN", -1_000, "Shopping"],
    [null, -1_000, null],
  ]);
});

test.afterEach(() => {
  setCountries("us-and-germany");
  takeRowsOut(ADDED);
  sql(`delete from public.fx_rates where ${RATE_OF_MONTH}`);
});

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
async function open(page: Page, address: string, heading: string): Promise<Response | null> {
  const reply = await page.goto(address, { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
  // A screen keeps its heading when its rows can't be read.
  await expect(page.getByText("can't be loaded"), address).toHaveCount(0);
  return reply;
}

const openTransactions = (page: Page) =>
  open(page, `/transactions?month=${MONTH}`, "Transactions");

/** The row in the table on a laptop, and the card on a phone. */
function rowOf(page: Page, name: string): Locator {
  return page.locator("tr, li").filter({ hasText: name }).filter({ visible: true });
}

const partsOf = (page: Page, name: string) => page.getByRole("list", { name: `Parts of ${name}` });

const toggleOf = (page: Page, text: string, name: string) =>
  page.getByRole("button", { name: `${text} of ${name}` });

async function expectSpent(page: Page, view: string, value: string): Promise<void> {
  await open(page, `/?month=${MONTH}&view=${view}`, "Overview");
  const summary = page.getByRole("region", { name: "Month summary" });
  // The figure stands beside its label, in the same box.
  await expect(summary.getByText("Spent", { exact: true }).locator("..")).toContainText(value);
}

for (const width of WIDTHS) {
  test.describe(`on a ${width.name}`, () => {
    test.use({ viewport: width.viewport });

    test("SPL-03 a split charge is one row, opens to its parts, and is found by them", async ({ page }) => {
      await openTransactions(page);
      await expect(page.getByText(/^3 rows in /)).toBeVisible();
      const bill = rowOf(page, "SAMPLE APP STORE");
      await expect(bill).toHaveCount(1);
      await expect(bill).toContainText("-$37.96");
      await expect(bill.getByText("Split", { exact: true }).filter({ visible: true })).toBeVisible();
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("spl-03-closed", width));

      const parts = partsOf(page, "SAMPLE APP STORE");
      await expect(parts).toHaveCount(0);
      await toggleOf(page, "Show 4 Parts", "SAMPLE APP STORE").click();
      await expect(parts.getByRole("listitem")).toHaveText([
        /^Cloud StorageHousing-\$2\.99$/,
        /^Family MusicEntertainment-\$16\.99$/,
        /^Language LessonsHealth-\$12\.99$/,
        /^No LabelPersonal, not in the budget-\$4\.99$/,
      ]);
      await expect(page.getByText(/^3 rows in /)).toBeVisible();
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("spl-03-open", width));
      await toggleOf(page, "Hide 4 Parts", "SAMPLE APP STORE").click();
      await expect(parts).toHaveCount(0);

      // One part has the category, so the row shows, already open.
      await page.getByRole("combobox", { name: "Type" }).selectOption("Spending");
      await page.getByRole("combobox", { name: "Category" }).selectOption("Entertainment");
      await expect(page.getByText(/^1 row in /)).toBeVisible();
      await expect(parts.getByText("matches the filters").locator("..")).toHaveText([
        "Family Music, matches the filters",
      ]);
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("spl-03-filtered", width));

      await page.getByRole("combobox", { name: "Type" }).selectOption("All Types");
      await page.getByRole("searchbox", { name: "Search this month" }).fill("language les");
      await expect(page.getByText(/^1 row in /)).toBeVisible();
      await expect(parts).toContainText("Language Lessons");
    });

    test("SPL-04 its parts count on Budget, Overview and Accounts, as one visit", async ({ page }) => {
      await open(page, `/budget?month=${MONTH}&view=us`, "Budget");
      const toggle = page.getByRole("button", { name: "Entertainment transactions" });
      await expect(page.locator("tr, li").filter({ has: toggle })).toContainText("$16.99");
      await toggle.click();
      const music = rowOf(page, "Family Music").last();
      await expect(music).toContainText("SAMPLE APP STORE");
      await expect(music).toContainText("-$16.99");
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("spl-04-budget", width));

      // 32.97 of the bill, and 6.50. The 4.99 is Personal.
      await expectSpent(page, "us", "$39.47");
      await picture(page, shotName("spl-04-overview", width));

      const account = sql(`select ${accountId("1111")}`);
      await open(page, `/accounts?account=${account}&from=${MONTH}&to=${MONTH}`, "Accounts");
      await expect(page.getByRole("img", { name: /^Spending by category, \$39\.47 in all\./ })).toBeVisible();
      const personal = page.locator("[data-side-lines] > div").filter({ hasText: "Personal" });
      await expect(personal.filter({ visible: true }).first()).toContainText("$4.99");
      await expect(rowOf(page, "SAMPLE APP STORE")).toHaveText(
        width.name === "phone" ? "SAMPLE APP STORE$32.971 visit" : "1SAMPLE APP STORE1$32.97",
      );
      await expectNoSidewaysScroll(page);
      await rowOf(page, "SAMPLE APP STORE").scrollIntoViewIfNeeded();
      await picture(page, shotName("spl-04-accounts", width));
    });

    test("SPL-05 a German one's dollars add up, and US Only hides it with its parts", async ({ page }) => {
      sql(`insert into public.fx_rates (user_id, rate_date, base, quote, rate)
        values (${USER}, '${MONTH}-01', 'EUR', 'USD', '1.08')`);
      await openTransactions(page);
      await expect(rowOf(page, "MUSTER LADEN")).toContainText("-$32.51-€30.00");
      await toggleOf(page, "Show 3 Parts", "MUSTER LADEN").click();
      await expect(partsOf(page, "MUSTER LADEN").getByRole("listitem")).toHaveText([
        "MUSTER SEIFEGroceries-$10.84-€10.00",
        "MUSTER SOCKENShopping-$10.83-€10.00",
        "No LabelPersonal, not in the budget-$10.84-€10.00",
      ]);
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("spl-05-euros", width));
      await expectSpent(page, "germany", "€20.00");
      // The US view's 39.47, and 10.84 and 10.83 of the 32.51.
      await expectSpent(page, "combined", "$61.14");

      setCountries("us-only");
      const reply = await openTransactions(page);
      // Development adds what the server read to its replies, for its own tools.
      if (process.env.SANDBOX_MODE === "production") {
        const sent = (await reply?.text()) ?? "";
        expect(sent).toContain("Family Music");
        for (const hidden of ["MUSTER", SHOP]) {
          expect(sent, "the page's data").not.toContain(hidden);
        }
      }
      await expect(page.getByText(/^2 rows in /)).toBeVisible();
      await expect(page.locator("body")).not.toContainText(/MUSTER|Girokonto|€/);
      await picture(page, shotName("spl-05-us-only", width));
      await expectSpent(page, "us", "$39.47");
    });

    test("SPL-06 Edit Row labels and hides a split row, and offers no type or category", async ({ page }) => {
      await openTransactions(page);
      await page.getByRole("button", { name: "Edit SAMPLE APP STORE" }).click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toContainText("This row is split into 4 parts.");
      await expect(dialog.getByRole("combobox")).toHaveCount(0);
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("spl-06-edit-row", width));
      await dialog.getByLabel("Label", { exact: true }).fill("App bill");
      await dialog.getByRole("button", { name: "Save Row" }).click();
      await expect(dialog).toHaveCount(0);

      await openTransactions(page);
      await expect(rowOf(page, "App bill")).toContainText("SAMPLE APP STORE");
      await toggleOf(page, "Show 4 Parts", "App bill").click();
      await expect(partsOf(page, "App bill").getByRole("listitem")).toHaveCount(4);

      await page.getByRole("button", { name: "Edit App bill" }).click();
      await dialog.getByLabel("Hide this row from totals").check();
      await dialog.getByRole("button", { name: "Save Row" }).click();
      await expect(dialog).toHaveCount(0);
      await expect(rowOf(page, "App bill")).toHaveCount(0);
      await expectSpent(page, "us", "$6.50");

      await openTransactions(page);
      await page.getByLabel("Show Hidden").check();
      await toggleOf(page, "Show 4 Parts", "App bill").click();
      await expect(partsOf(page, "App bill").getByRole("listitem")).toHaveCount(4);
    });
  });
}

test.describe("at desktop width", () => {
  test.use({ viewport: DESKTOP });

  test("SPL-06 a row that another tab split refuses a type, then takes its label", async ({ page }) => {
    splitRow(BILL, []);
    await openTransactions(page);
    await page.getByRole("button", { name: "Edit SAMPLE APP STORE" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Label", { exact: true }).fill("App bill");
    await dialog.getByLabel("Type", { exact: true }).selectOption({ label: "Income" });
    splitRow(BILL, BILL_PARTS);

    await dialog.getByRole("button", { name: "Save Row" }).click();
    await expect(dialog.getByRole("alert")).toHaveText(
      "This row wasn't saved, because it's split into parts and each part has its own type and category. You can see the parts on Transactions.",
    );
    await expect(dialog).toContainText("This row is split into 4 parts.");
    await expect(dialog.getByRole("combobox")).toHaveCount(0);
    await picture(page, "spl-06-refused");

    await dialog.getByRole("button", { name: "Save Row" }).click();
    await expect(dialog).toHaveCount(0);
    expect(sql(`select type || ' ' || note from public.transactions where id = '${BILL}'`)).toBe(
      "split App bill",
    );
    await expect(rowOf(page, "App bill")).toContainText("SAMPLE APP STORE");
  });

  test("SPL-07 a category that a part uses can't be deleted, and says so", async ({ page }) => {
    const category = "Split check";
    const remove = page.getByRole("button", { name: `Delete ${category}`, exact: true });
    // Inside the page, because Next's dev badge is a status too while it renders.
    const notice = pageNotice(page);
    await open(page, "/settings", "Settings");
    await page.getByRole("textbox", { name: "New Category" }).fill(category);
    await page.getByRole("button", { name: "Add Category" }).click();
    await expect(remove).toBeEnabled();
    splitRow(BILL, [
      ["Cloud Storage", -299, category],
      [null, -3_497, null],
    ]);

    await remove.click();
    await expect(notice).toHaveText(
      "This category can't be deleted because it has 0 transactions, 1 split part and 0 rules. Change those first, then try again.",
    );
    await picture(page, "spl-07-refused");

    takeRowsOut([BILL]);
    await remove.click();
    await expect(notice).toHaveText(`${category} deleted.`);
    await expect(remove).toHaveCount(0);
  });

  test("SPL-08 Review has a split row under Possible Duplicates alone, and Dismiss keeps its parts", async ({
    page,
  }) => {
    sql(`update public.transactions set possible_duplicate = true where id = '${BILL}'`);
    for (const section of ["", "?section=no-merchant", "?section=transfers"]) {
      await open(page, `/review${section}`, "Review Inbox");
      await expect(rowOf(page, "SAMPLE APP STORE"), section).toHaveCount(0);
    }

    await open(page, "/review?section=duplicates", "Review Inbox");
    const row = rowOf(page, "SAMPLE APP STORE");
    await expect(row).toContainText("-$37.96");
    await row.scrollIntoViewIfNeeded();
    await picture(page, "spl-08-duplicates");
    await row.getByRole("button", { name: /^Dismiss / }).click();
    await expect(row).toHaveCount(0);
    // The list drops it before the server has answered, so wait for what's stored.
    await expect
      .poll(() => sql(`select type || ' ' || possible_duplicate from public.transactions where id = '${BILL}'`))
      .toBe("split false");

    await openTransactions(page);
    await toggleOf(page, "Show 4 Parts", "SAMPLE APP STORE").click();
    await expect(partsOf(page, "SAMPLE APP STORE").getByRole("listitem")).toHaveCount(4);
  });

  test("SPL-08 No Merchant says why a row that another tab split wasn't saved", async ({ page }) => {
    addRows([
      { id: NUMBER, lastFour: "1111", postedOn: `${MONTH}-20`, minor: -1_234, description: "[REDACTED]" },
    ]);
    await open(page, "/review?section=no-merchant", "Review Inbox");
    const card = page.getByRole("region", { name: /^Row from / }).filter({ hasText: "-$12.34" });
    await card.getByLabel("Category").selectOption({ label: "Housing" });
    splitRow(NUMBER, [
      ["Cloud Storage", -1_000, "Health"],
      [null, -234, null],
    ]);

    await card.getByRole("button", { name: "Save Row" }).click();
    // The row is decided, so its card goes, and the page has to say what happened.
    await expect(card).toHaveCount(0);
    await expect(page.getByRole("main").getByRole("status")).toHaveText(
      "[REDACTED] This row wasn't saved, because it's split into parts and each part has its own type and category. You can see the parts on Transactions.",
    );
    await picture(page, "spl-08-no-merchant");
    expect(sql(`select type from public.transactions where id = '${NUMBER}'`)).toBe("split");
  });
});
