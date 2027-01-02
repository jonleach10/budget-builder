import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { addRows, sql, takeRowsOut } from "./ownerRows.ts";
import { expect, test, type Locator, type Page } from "./test.ts";
import { expectNoSidewaysScroll, expectTextsApart, shotName, WIDTHS } from "./widths.ts";

const BY_MONTH = "Share sorted automatically, by month";

const TODAYS_ROW = "00000000-0000-4000-8000-00000000f091";

/** On the first days of a month, the seed has nothing in it for the share to count. */
function addTodaysRow(): void {
  const postedOn = new Date().toISOString().slice(0, 10);
  addRows([
    { id: TODAYS_ROW, lastFour: "2222", postedOn, minor: -1_250, description: "SAMPLE CORNER SHOP", category: "Groceries" },
  ]);
  sql(`update public.transactions set category_source = 'rule' where id = '${TODAYS_ROW}'`);
}

/** Such as "December 2026", the current month in UTC as the app reads it. */
function thisMonth(): string {
  return new Date().toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** As the app names a month in an address, such as 2026-11. */
function lastMonth(): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1))
    .toISOString()
    .slice(0, 7);
}

async function switchTo(page: Page, label: "US Only" | "US and Germany"): Promise<void> {
  await page.goto("/settings");
  await page.getByRole("button", { name: `Switch to ${label}...` }).click();
  await page
    .getByRole("dialog", { name: `Switch to ${label}` })
    .getByRole("button", { name: `Switch to ${label}`, exact: true })
    .click();
  await expect(page.getByText(`Switched to ${label}.`)).toBeVisible();
}

/** The section alone: it's last on the page, below the fold. */
async function picture(page: Page, section: Locator, name: string): Promise<void> {
  const folder = process.env.SANDBOX_SHOT_DIR ?? "sandbox/.shots";
  mkdirSync(folder, { recursive: true });
  // Next's dev badge floats over the page, and it isn't part of the app.
  await page.addStyleTag({ content: "nextjs-portal { display: none; }" });
  await section.screenshot({ path: join(folder, `${name}.png`), animations: "disabled" });
}

for (const width of WIDTHS) {
  test.describe(`on a ${width.name}`, () => {
    test.use({ viewport: width.viewport });

    test.beforeEach(() => {
      takeRowsOut([TODAYS_ROW]);
      addTodaysRow();
    });
    test.afterEach(() => takeRowsOut([TODAYS_ROW]));

    // RUL-07.
    test("Sorted Automatically shows the share last, with 12 months newest first", async ({
      page,
    }) => {
      await page.goto("/rules");
      const section = page.getByRole("region", { name: "Sorted Automatically" });
      await expect(section).toBeVisible();

      // Last on the page, after the rule lists.
      const sections = page.locator("main section");
      await expect(sections.last()).toHaveAccessibleName("Sorted Automatically");

      await expect(section.getByText(thisMonth(), { exact: true }).first()).toBeVisible();
      await expect(section.getByText(/^\d+%$/).first()).toBeVisible();
      for (const key of ["Rule", "Past Category", "Bank Type", "Chosen by You"]) {
        await expect(section.getByText(key, { exact: true }).first()).toBeVisible();
      }

      const months =
        width.name === "phone"
          ? section.getByRole("list", { name: BY_MONTH }).getByRole("listitem")
          : section.getByRole("table", { name: BY_MONTH }).locator("tbody tr");
      await expect(months).toHaveCount(12);
      await expect(months.first()).toContainText(thisMonth());
      await expect(months.first()).toContainText("so far");

      expect(await section.innerText()).not.toMatch(/history/i);
      await expectNoSidewaysScroll(page);
      await picture(page, section, shotName("rul-07-sorted-automatically", width));
    });
  });
}

// The fake owner's German rows all start in review, so one is sorted by hand first.
test("with US Only, Sorted Automatically leaves out rows on German accounts", async ({ page }) => {
  const lastMonthRow = () =>
    page
      .getByRole("region", { name: "Sorted Automatically" })
      .getByRole("table", { name: BY_MONTH })
      .locator("tbody tr")
      .nth(1);
  const counted = async () => {
    await page.goto("/rules");
    await expect(lastMonthRow()).toBeVisible();
    return Number((await lastMonthRow().locator("td").last().innerText()).replaceAll(",", ""));
  };

  const before = await counted();
  await page.goto(`/transactions?month=${lastMonth()}`);
  await page
    .getByRole("combobox", { name: "Account", exact: true })
    .selectOption({ label: "Sandbox Girokonto" });
  await page
    .getByRole("row")
    .filter({ hasText: "Needs Review" })
    .first()
    .getByRole("button", { name: /^Edit / })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Type").selectOption({ label: "Spending" });
  await dialog.getByLabel("Category", { exact: true }).selectOption({ label: "Groceries" });
  await dialog.getByRole("button", { name: "Save Row" }).click();
  await expect(dialog).toBeHidden();
  expect(await counted()).toBe(before + 1);

  // The other flows need US and Germany, so it's always switched back.
  await switchTo(page, "US Only");
  try {
    expect(await counted()).toBeLessThanOrEqual(before);
    await picture(
      page,
      page.getByRole("region", { name: "Sorted Automatically" }),
      "rul-07-us-only",
    );
  } finally {
    await switchTo(page, "US and Germany");
  }
  expect(await counted()).toBe(before + 1);
});

test("RUL-07 the parts of the share stay apart at every window width", async ({ page }) => {
  takeRowsOut([TODAYS_ROW]);
  addTodaysRow();
  try {
    await page.goto("/rules");
    const section = page.getByRole("region", { name: "Sorted Automatically" });
    await expect(section.getByText("Chosen by You", { exact: true })).toBeVisible();
    await expectTextsApart(page, section);
    await page.setViewportSize({ width: 768, height: 800 });
    await picture(page, section, "rul-07-narrow");
  } finally {
    takeRowsOut([TODAYS_ROW]);
  }
});
