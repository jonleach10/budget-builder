import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { addRows, choosePayments, monthsAgo, sql, takeRowsOut, USER } from "./ownerRows.ts";
import { expect, test, type Locator, type Page, type Response } from "./test.ts";
import { expectNoSidewaysScroll, shotName, WIDTHS } from "./widths.ts";

/**
 * RMB-04 and RMB-05: each side of a reimbursement names the other. RMB-04 reads
 * the seed's dinners, in the 14th month back and the one after it. RMB-05 needs a
 * row on a German account, so it adds its own, long before the seed's.
 */

const PAID = monthsAgo(14);
const AFTER = monthsAgo(13);

/** Such as "October 2025". */
function longMonth(month: string): string {
  return new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

async function picture(page: Page, name: string): Promise<void> {
  const folder = process.env.SANDBOX_SHOT_DIR ?? "sandbox/.shots";
  mkdirSync(folder, { recursive: true });
  // Next's dev badge floats over the page, and it isn't part of the app.
  await page.addStyleTag({ content: "nextjs-portal { display: none; }" });
  await page.screenshot({ path: join(folder, `${name}.png`), animations: "disabled" });
}

/** The row in the table on a laptop, and the card on a phone. */
function rowOf(page: Page, name: string): Locator {
  return page.locator("tr, li").filter({ hasText: name }).filter({ visible: true });
}

/** Waits for the page to go quiet, because a click before React attaches is lost. */
async function openTransactions(page: Page, month: string): Promise<Response | null> {
  const reply = await page.goto(`/transactions?month=${month}`, { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { level: 1, name: "Transactions" })).toBeVisible();
  return reply;
}

async function openRow(page: Page, name: string): Promise<Locator> {
  await page.getByRole("button", { name: `Edit ${name}` }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  return dialog;
}

for (const width of WIDTHS) {
  test(`RMB-04 each side of a pair names the other, in another month too, at ${width.name} width`, async ({
    page,
  }) => {
    await page.setViewportSize(width.viewport);
    await openTransactions(page, PAID);
    const dinner = rowOf(page, "SAMPLE HARBOR GRILL");
    await expect(dinner).toContainText("-$200.00");
    await expect(dinner).toContainText("$100.00 counted");
    await expect(dinner).toContainText("Paid back");
    await expect(rowOf(page, "SAMPLE FRIEND A")).toContainText("Pays back");
    await expect(rowOf(page, "SAMPLE BISTRO")).not.toContainText(/counted|Paid back/);
    await expectNoSidewaysScroll(page);
    await picture(page, shotName("rmb-04-transactions", width));

    // The dinner names the money that came back the month after, and leads there.
    // A search only the dinner matches would hide that row, so it's cleared.
    const search = page.getByRole("searchbox", { name: "Search this month" });
    const showHidden = page.getByLabel("Show Hidden");
    await search.fill("HARBOR");
    await showHidden.check();
    await expect(rowOf(page, "SAMPLE BISTRO")).toHaveCount(0);
    const paidBack = (await openRow(page, "SAMPLE HARBOR GRILL")).getByRole("region", {
      name: "Paid Back",
    });
    await expect(paidBack).toContainText("SAMPLE FRIEND B");
    await expect(paidBack).toContainText("Sandbox Savings");
    await expect(paidBack).toContainText("$100.00Part used");
    await expect(paidBack).toContainText("Counted$100.00");
    await paidBack.scrollIntoViewIfNeeded();
    await picture(page, shotName("rmb-04-paid-back", width));
    await paidBack.getByRole("link", { name: `Show in ${longMonth(AFTER)}` }).click();
    await expect(page).toHaveURL(new RegExp(`/transactions\\?month=${AFTER}$`));
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(rowOf(page, "SAMPLE FRIEND B")).toBeVisible();
    await expect(search).toHaveValue("");
    await expect(showHidden).toBeChecked();
    await showHidden.uncheck();

    await expect(rowOf(page, "SAMPLE FRIEND C")).toContainText("$20.00 left over, counted as income");
    await expect(rowOf(page, "SAMPLE FRIEND D")).toContainText("Waiting for a payment");
    await expect(rowOf(page, "SAMPLE FRIEND D")).not.toContainText("Pays back");
    await expect(rowOf(page, "SAMPLE PIZZA")).toContainText("$0.00 counted");
    await expectNoSidewaysScroll(page);
    await picture(page, shotName("rmb-04-month-after", width));

    // The money back names the dinner, and going back doesn't open the first row again.
    const paysBack = (await openRow(page, "SAMPLE FRIEND B")).getByRole("region", {
      name: "Pays Back",
    });
    await expect(paysBack).toContainText("SAMPLE HARBOR GRILL");
    await expect(paysBack).toContainText("Part $100.00");
    await expect(paysBack).toContainText("Nothing left over.");
    await paysBack.scrollIntoViewIfNeeded();
    await picture(page, shotName("rmb-04-pays-back", width));
    await paysBack.getByRole("link", { name: `Show in ${longMonth(PAID)}` }).click();
    await expect(page).toHaveURL(new RegExp(`/transactions\\?month=${PAID}$`));
    await expect(rowOf(page, "SAMPLE HARBOR GRILL")).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test(`RMB-04 Budget and Overview say what came back and what's left over, at ${width.name} width`, async ({
    page,
  }) => {
    await page.setViewportSize(width.viewport);
    await page.goto(`/budget?month=${PAID}&view=us`, { waitUntil: "networkidle" });
    const toggle = page.getByRole("button", { name: "Dining transactions" });
    // 100.00 and 100.00 counted, and 18.50.
    await expect(page.locator("tr, li").filter({ has: toggle })).toContainText("$218.50");
    await toggle.click();
    await expect(page.getByText(/^Paid back \$100\.00 on /).filter({ visible: true })).toHaveCount(2);
    await expect(page.getByText("$100.00 counted").filter({ visible: true })).toHaveCount(2);
    await expectNoSidewaysScroll(page);
    await picture(page, shotName("rmb-04-budget", width));

    await page.goto(`/?month=${AFTER}&view=us`);
    const summary = page.getByRole("region", { name: "Month summary" });
    await expect(summary).toContainText("Includes $65.00 left over from reimbursements");
    await expectNoSidewaysScroll(page);
    await picture(page, shotName("rmb-04-overview", width));
  });
}

const GERMAN_HOTEL = "00000000-0000-4000-8000-00000000f051";
const DOLLARS_BACK = "00000000-0000-4000-8000-00000000f052";
const DINNER = "00000000-0000-4000-8000-00000000f053";
const EUROS_BACK = "00000000-0000-4000-8000-00000000f054";
const EURO_FRIEND = "00000000-0000-4000-8000-00000000f055";
const ADDED = [GERMAN_HOTEL, DOLLARS_BACK, DINNER, EUROS_BACK, EURO_FRIEND];
const MIXED = monthsAgo(28);
/** Combined needs the rate on the first of its month, and the seed's rates start later. */
const RATE_OF_MONTH = `user_id = ${USER} and rate_date = '${MIXED}-01'`;

const setCountries = (countries: "us-only" | "us-and-germany") =>
  sql(`update public.settings set countries = '${countries}' where user_id = ${USER}`);

test.describe("with the other row on a German account", () => {
  test.beforeEach(() => {
    takeRowsOut(ADDED);
    addRows([
      { id: GERMAN_HOTEL, lastFour: "3333", postedOn: `${MIXED}-04`, minor: -20_000, description: "MUSTER HOTEL", category: "Dining", euro: { rate: "1.08", baseMinor: -21_600 } },
      { id: DOLLARS_BACK, lastFour: "4444", postedOn: `${MIXED}-06`, minor: 10_000, description: "SAMPLE DOLLARS BACK" },
      { id: DINNER, lastFour: "1111", postedOn: `${MIXED}-10`, minor: -20_000, description: "SAMPLE SHARED DINNER", category: "Dining" },
      { id: EUROS_BACK, lastFour: "3333", postedOn: `${MIXED}-12`, minor: 9_259, description: "MUSTER EUROS BACK", euro: { rate: "1.08", baseMinor: 10_000 } },
      // At another day's rate than the hotel, as most days are.
      { id: EURO_FRIEND, lastFour: "3333", postedOn: `${MIXED}-08`, minor: 5_000, description: "MUSTER FREUND", euro: { rate: "1.10", baseMinor: 5_500 } },
    ]);
    choosePayments(DOLLARS_BACK, [{ payment: GERMAN_HOTEL, amount: 10_000, counted: 9_259 }]);
    choosePayments(EUROS_BACK, [{ payment: DINNER, amount: 9_259, counted: 10_000 }]);
    choosePayments(EURO_FRIEND, [{ payment: GERMAN_HOTEL, amount: 5_000 }]);
  });

  test.afterEach(() => {
    setCountries("us-and-germany");
    takeRowsOut(ADDED);
    sql(`delete from public.fx_rates where ${RATE_OF_MONTH}`);
  });

  for (const width of WIDTHS) {
    test(`RMB-05 two people under one payment, with the euros beside the dollars, at ${width.name} width`, async ({
      page,
    }) => {
      await page.setViewportSize(width.viewport);
      await openTransactions(page, MIXED);
      // 200.00 less 92.59 and 50.00 is €57.41.
      await expect(rowOf(page, "MUSTER HOTEL")).toContainText("-$216.00-€200.00$62.00 counted");
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("rmb-05-three-amounts", width));

      const paidBack = (await openRow(page, "MUSTER HOTEL")).getByRole("region", {
        name: "Paid Back",
      });
      const people = paidBack.getByRole("listitem");
      await expect(people).toHaveCount(2);
      await expect(people.nth(0)).toContainText("SAMPLE DOLLARS BACK");
      await expect(people.nth(0)).toContainText("$100.00€92.59Part used");
      await expect(people.nth(1)).toContainText("MUSTER FREUND");
      await expect(people.nth(1)).toContainText("$54.00€50.00Part used");
      await paidBack.scrollIntoViewIfNeeded();
      await picture(page, shotName("rmb-05-two-people", width));
      await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();

      // The same €50.00 on its own row, at its own rate.
      const paysBack = (await openRow(page, "MUSTER FREUND")).getByRole("region", {
        name: "Pays Back",
      });
      await expect(paysBack).toContainText("-$216.00-€200.00Part $55.00 (€50.00)");
      await paysBack.scrollIntoViewIfNeeded();
      await picture(page, shotName("rmb-05-euros-back", width));

      sql(`insert into public.fx_rates (user_id, rate_date, base, quote, rate)
        values (${USER}, '${MIXED}-01', 'EUR', 'USD', '1.08')`);
      await page.goto(`/budget?month=${MIXED}&view=combined`, { waitUntil: "networkidle" });
      const toggle = page.getByRole("button", { name: "Dining transactions" });
      // 62.00 for the hotel, and 100.00 for the dinner.
      await expect(page.locator("tr, li").filter({ has: toggle })).toContainText("$162.00");
      await toggle.click();
      const shown = (text: string | RegExp) => page.getByText(text).filter({ visible: true });
      await expect(shown(/^Paid back \$54\.00 on /)).toHaveCount(1);
      await expect(shown("$62.00 counted")).toHaveCount(1);
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("rmb-05-budget-combined", width));
    });

    test(`RMB-05 US Only still counts it and names nothing German, at ${width.name} width`, async ({
      page,
    }) => {
      await page.setViewportSize(width.viewport);
      await openTransactions(page, MIXED);
      await expect(rowOf(page, "MUSTER HOTEL")).toBeVisible();

      setCountries("us-only");
      const reply = await openTransactions(page, MIXED);
      // Development adds what the server read to its replies, for its own tools.
      if (process.env.SANDBOX_MODE === "production") {
        const sent = (await reply?.text()) ?? "";
        expect(sent).toContain(DINNER);
        for (const hidden of ["MUSTER", GERMAN_HOTEL, EUROS_BACK, EURO_FRIEND]) {
          expect(sent, "the page's data").not.toContain(hidden);
        }
      }
      const back = rowOf(page, "SAMPLE DOLLARS BACK");
      await expect(back).toContainText("Pays back a payment that isn't shown");
      await expect(rowOf(page, "SAMPLE SHARED DINNER")).toContainText("$100.00 counted");
      await expect(page.locator("body")).not.toContainText(/MUSTER|Girokonto|€/);
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("rmb-05-us-only", width));

      const dialog = await openRow(page, "SAMPLE SHARED DINNER");
      const paidBack = dialog.getByRole("region", { name: "Paid Back" });
      await expect(paidBack).toContainText("$100.00");
      await expect(paidBack.getByRole("link")).toHaveCount(0);
      await expect(page.locator("body")).not.toContainText(/MUSTER|Girokonto|€/);
      await paidBack.scrollIntoViewIfNeeded();
      await picture(page, shotName("rmb-05-us-only-opened", width));
    });
  }
});
