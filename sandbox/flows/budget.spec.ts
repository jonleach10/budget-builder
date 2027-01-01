import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { addRows, takeRowsOut } from "./ownerRows.ts";
import { expect, test, type Page } from "./test.ts";
import { expectNoSidewaysScroll, shotName, WIDTHS } from "./widths.ts";

/** The seed labels last month's newest SAMPLE GROCER row, in Groceries. */
const LABEL = "Weekly shop";

function monthsAgo(count: number): string {
  const now = new Date();
  const start = new Date(Date.UTC(now.getFullYear(), now.getMonth() - count, 1));
  return start.toISOString().slice(0, 7);
}

const lastMonth = () => monthsAgo(1);

/** A category's rows only show after a click, so sandbox:shot can't reach them. */
async function picture(page: Page, name: string): Promise<void> {
  const folder = process.env.SANDBOX_SHOT_DIR ?? "sandbox/.shots";
  mkdirSync(folder, { recursive: true });
  // Next's dev badge floats over rows, and it isn't part of the app.
  await page.addStyleTag({ content: "nextjs-portal { display: none; }" });
  await page.screenshot({
    path: join(folder, `${name}.png`),
    animations: "disabled",
  });
}

async function openGroceries(page: Page): Promise<void> {
  await page.goto(`/budget?month=${lastMonth()}&view=us`);
  await expect(page.getByRole("heading", { name: "Budget" })).toBeVisible();
  // The other layout's button is in the page too, hidden, so this names the shown one.
  await page.getByRole("button", { name: "Groceries transactions" }).click();
}

test("a labeled row shows its label, with the bank text under it", async ({ page }) => {
  await openGroceries(page);

  const row = page
    .getByRole("table", { name: "Groceries transactions" })
    .getByRole("row")
    .filter({ hasText: LABEL });
  await expect(row).toHaveCount(1);
  await expect(row.getByText(LABEL, { exact: true })).toBeVisible();
  await expect(row.getByText(/^SAMPLE GROCER/)).toBeVisible();

  await row.scrollIntoViewIfNeeded();
  await picture(page, "budget-label-laptop");
});

test("a labeled row shows its label on a phone too", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openGroceries(page);

  // The category's list item holds its rows' items, so the last match is the row.
  const item = page.getByRole("listitem").filter({ hasText: LABEL }).last();
  await expect(item.getByText(LABEL, { exact: true })).toBeVisible();
  await expect(item.getByText(/^SAMPLE GROCER/)).toBeVisible();

  await item.scrollIntoViewIfNeeded();
  await picture(page, "budget-label-phone");
});

test.describe("with a grocery row of its own", () => {
  const PLAIN_ROW = "00000000-0000-4000-8000-00000000f092";
  const PLAIN_TEXT = "SAMPLE PLAIN GROCERIES";

  // The seed's rows are random by month, and some months have no grocery row but the labeled one.
  test.beforeEach(() => {
    takeRowsOut([PLAIN_ROW]);
    addRows([
      { id: PLAIN_ROW, lastFour: "2222", postedOn: `${lastMonth()}-10`, minor: -2_150, description: PLAIN_TEXT, category: "Groceries" },
    ]);
  });
  test.afterEach(() => takeRowsOut([PLAIN_ROW]));

  test("a row with no label shows the bank text alone", async ({ page }) => {
    await openGroceries(page);

    const plain = page
      .getByRole("table", { name: "Groceries transactions" })
      .locator("tbody tr")
      .filter({ hasText: PLAIN_TEXT });
    await expect(plain).toBeVisible();
    // One line of text in the Description cell: no caption under it.
    await expect(plain.locator("td").nth(1).locator("div div")).toHaveCount(1);
  });
});

const amountFor = (page: Page, category: string) =>
  page.getByRole("textbox", { name: `Budget for ${category}` });

/** Waits for the page to go quiet, because a click before React attaches is lost. */
async function openBudget(page: Page, month: string): Promise<void> {
  await page.goto(`/budget?month=${month}&view=us`, { waitUntil: "networkidle" });
}

for (const width of WIDTHS) {
  test.describe(`on a ${width.name}`, () => {
    test.use({ viewport: width.viewport });

    test("BUD-03: an amount that can't be saved says why, and nothing is saved", async ({
      page,
    }) => {
      await openBudget(page, lastMonth());
      const refused = [
        ["Groceries", "10,000,000.01", "Enter 10,000,000.00 or less."],
        ["Dining", "abc", "Enter an amount such as 450.00."],
        ["Shopping", "-5", "Enter an amount of 0.00 or more."],
      ] as const;
      const before = await Promise.all(
        refused.map(([category]) => amountFor(page, category).inputValue()),
      );

      for (const [category, text] of refused) await amountFor(page, category).fill(text);
      await page.getByRole("button", { name: "Save Budget" }).click();

      await expect(
        page.getByText("The budget wasn't saved. Correct the highlighted amounts and try again."),
      ).toBeVisible();
      for (const [category, , message] of refused) {
        await expect(page.getByText(message).filter({ visible: true })).toHaveCount(1);
        await expect(amountFor(page, category)).toHaveAttribute("aria-invalid", "true");
      }
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("bud-03-refused", width));
      // The message leaves the category's name room for one line, 44 high on a phone.
      const name = await page.getByRole("button", { name: "Groceries transactions" }).boundingBox();
      expect(name?.height, "Groceries fits on one line").toBeLessThanOrEqual(44);

      await page.reload();
      for (const [index, [category]] of refused.entries()) {
        await expect(amountFor(page, category)).toHaveValue(before[index]);
      }
    });

    // A year back, so no month another flow copies from is nearest to it.
    test("BUD-03: a month at the largest amounts still opens", async ({ page }) => {
      await openBudget(page, monthsAgo(12));
      await amountFor(page, "Groceries").fill("10,000,000.00");
      await amountFor(page, "Dining").fill("10,000,000.00");
      await page.getByRole("button", { name: "Save Budget" }).click();
      await expect(page.getByText("Budget saved.")).toBeVisible();

      await page.reload();
      await expect(amountFor(page, "Groceries")).toHaveValue("10000000.00");
      const totals =
        width.name === "phone"
          ? page.getByRole("region", { name: "Totals" })
          : page.getByRole("row", { name: /^Total/ });
      await expect(totals).toContainText("$20,000,000.00");
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("bud-03-largest", width));
    });
  });
}
