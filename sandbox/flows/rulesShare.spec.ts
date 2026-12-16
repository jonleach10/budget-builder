import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { expectNoSidewaysScroll, shotName, WIDTHS } from "./widths.ts";

const BY_MONTH = "Share sorted automatically, by month";

/** Such as "December 2026", the current month in UTC as the app reads it. */
function thisMonth(): string {
  return new Date().toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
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
