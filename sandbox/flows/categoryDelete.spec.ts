import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { expectNoSidewaysScroll, shotName, WIDTHS } from "./widths.ts";

/**
 * SET-04: deleting a category that's in use. One that's been in a budget can
 * never be deleted, so each test leaves the categories it adds.
 */

const USED_IN_A_BUDGET =
  "This category can't be deleted because it's been used in a budget. Budgets keep every category they've used, even at 0.00. You can rename it instead.";

/** Any trace of Germany a screen could show. */
const GERMANY = /Germany|German|Commerzbank|Girokonto|Combined|\bEUR\b/;

async function picture(page: Page, name: string): Promise<void> {
  const folder = process.env.SANDBOX_SHOT_DIR ?? "sandbox/.shots";
  mkdirSync(folder, { recursive: true });
  // Next's dev badge floats over the page, and it isn't part of the app.
  await page.addStyleTag({ content: "nextjs-portal { display: none; }" });
  await page.screenshot({ path: join(folder, `${name}.png`), animations: "disabled" });
}

/** Waits for the page to go quiet, because text typed before React attaches is lost. */
async function open(page: Page, address: string): Promise<void> {
  await page.goto(address, { waitUntil: "networkidle" });
}

const deleteButton = (page: Page, category: string) =>
  page.getByRole("button", { name: `Delete ${category}`, exact: true });

// Inside the page, because Next's dev badge is a status too while it renders.
const notice = (page: Page) => page.getByRole("main").getByRole("status");

async function addCategory(page: Page, name: string): Promise<void> {
  await open(page, "/settings");
  await page.getByRole("textbox", { name: "New Category" }).fill(name);
  await page.getByRole("button", { name: "Add Category" }).click();
  await expect(deleteButton(page, name)).toBeEnabled();
}

async function saveAmount(page: Page, category: string, text: string, shown: string): Promise<void> {
  const field = page.getByRole("textbox", { name: `Budget for ${category}` });
  await field.fill(text);
  await page.getByRole("button", { name: "Save Budget" }).click();
  await expect(page.getByText("Budget saved.")).toBeVisible();
  await expect(field).toHaveValue(shown);
}

async function switchTo(page: Page, label: "US Only" | "US and Germany"): Promise<void> {
  await open(page, "/settings");
  await page.getByRole("button", { name: `Switch to ${label}...` }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: `Switch to ${label}`, exact: true })
    .click();
  await expect(notice(page)).toHaveText(`Switched to ${label}.`);
}

for (const width of WIDTHS) {
  test.describe(`on a ${width.name}`, () => {
    test.use({ viewport: width.viewport });

    test("a category whose budget amount was cleared says why it stays", async ({ page }) => {
      const category = `Cleared ${width.name}`;
      await addCategory(page, category);
      await open(page, "/budget?view=us");
      await saveAmount(page, category, "50", "50.00");
      await open(page, "/budget?view=us");
      await saveAmount(page, category, "", "0.00");

      await open(page, "/settings");
      await deleteButton(page, category).click();
      await expect(notice(page)).toHaveText(USED_IN_A_BUDGET);
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("set-04-used-in-a-budget", width));

      await page.reload();
      await expect(deleteButton(page, category)).toBeVisible();
    });

    test("a category with rows and a rule, and no budget, asks to change those", async ({
      page,
    }) => {
      await open(page, "/settings");
      await deleteButton(page, "Health").click();
      await expect(notice(page)).toHaveText(
        /^This category can't be deleted because it has \d+ transactions? and 1 rule\. Change those first, then try again\.$/,
      );
    });

    test("with US Only, a German amount isn't mentioned", async ({ page }) => {
      const category = `Abroad ${width.name}`;
      await addCategory(page, category);
      await open(page, "/budget?view=germany");
      await saveAmount(page, category, "50", "50.00");

      await switchTo(page, "US Only");
      try {
        await deleteButton(page, category).click();
        await expect(notice(page)).toHaveText(USED_IN_A_BUDGET);
        const text = await page.locator("body").innerText();
        expect(text.replaceAll("Switch to US and Germany...", "")).not.toMatch(GERMANY);
        await picture(page, shotName("set-04-us-only", width));
      } finally {
        await switchTo(page, "US and Germany");
      }
      await expect(deleteButton(page, category)).toBeVisible();
    });
  });
}
