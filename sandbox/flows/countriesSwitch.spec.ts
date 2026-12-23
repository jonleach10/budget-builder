import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  expectFillsWidth,
  expectNoSidewaysScroll,
  openFromMenu,
  shotName,
  WIDTHS,
  type Width,
} from "./widths.ts";

// The fake owner, who has US and Germany and a German account with rows.
const GIROKONTO = "Sandbox Girokonto · Ending 3333";
const FIRST_ACCOUNT = "Sandbox Card · Ending 2222";

async function picture(page: Page, name: string): Promise<void> {
  const folder = process.env.SANDBOX_SHOT_DIR ?? "sandbox/.shots";
  mkdirSync(folder, { recursive: true });
  // Next's dev badge floats over the page, and it isn't part of the app.
  await page.addStyleTag({ content: "nextjs-portal { display: none; }" });
  await page.screenshot({ path: join(folder, `${name}.png`), animations: "disabled" });
}

function picker(page: Page) {
  return page.getByRole("combobox", { name: "Account" });
}

/** On a phone, the confirm step's buttons fill the dialog's width. */
async function checkButtons(dialog: Locator, confirm: string, width: Width): Promise<void> {
  if (width.name !== "phone") return;
  await expectFillsWidth(dialog.getByRole("button", { name: "Cancel" }));
  await expectFillsWidth(dialog.getByRole("button", { name: confirm, exact: true }));
}

/** Opens Settings and switches, through the confirm step. */
async function switchTo(
  page: Page,
  label: "US Only" | "US and Germany",
  width: Width,
): Promise<void> {
  await page.goto("/settings");
  await page.getByRole("button", { name: `Switch to ${label}...` }).click();
  const dialog = page.getByRole("dialog", { name: `Switch to ${label}` });
  await expect(dialog).toBeVisible();
  await checkButtons(dialog, `Switch to ${label}`, width);
  await dialog.getByRole("button", { name: `Switch to ${label}`, exact: true }).click();
  await expect(page.getByText(`Switched to ${label}.`)).toBeVisible();
  await expect(dialog).toHaveCount(0);
}

// CTY-09, at each width in turn. The other flows need US and Germany, so it's always switched back.
for (const width of WIDTHS) {
  test.describe(`on a ${width.name}`, () => {
    test.use({ viewport: width.viewport });

    test("switching to US Only hides Germany everywhere, deletes nothing, and switching back shows it all", async ({
      page,
    }) => {
      // Remember the Girokonto, as the last account viewed.
      await page.goto("/accounts");
      await picker(page).selectOption({ label: GIROKONTO });
      // The picker's address names the period too; wait for it, so no later goto is cut short.
      await expect(page).toHaveURL(/\/accounts\?account=[0-9a-f-]+&from=/);
      await expect(page.getByText(/Amounts are in EUR/)).toBeVisible();
      const girokonto = new URL(page.url()).searchParams.get("account");

      // Cancel changes nothing.
      await page.goto("/settings");
      await page.getByRole("button", { name: "Switch to US Only..." }).click();
      const dialog = page.getByRole("dialog", { name: "Switch to US Only" });
      await expect(dialog).toContainText("Nothing is deleted");
      await checkButtons(dialog, "Switch to US Only", width);
      await picture(page, shotName("cty-09-confirm-us-only", width));
      await dialog.getByRole("button", { name: "Cancel" }).click();
      await expect(page.getByRole("button", { name: "Switch to US Only..." })).toBeVisible();

      await switchTo(page, "US Only", width);
      try {
        await expectNoSidewaysScroll(page);
        await picture(page, shotName("cty-09-settings-us-only", width));

        // The remembered German account falls back like a missing one, and so does the address.
        if (width.name === "phone") {
          await openFromMenu(page, "Accounts");
        } else {
          await page.goto("/accounts");
        }
        await expect(picker(page).locator("option:checked")).toHaveText(FIRST_ACCOUNT);
        await expect(picker(page).locator("option", { hasText: "Girokonto" })).toHaveCount(0);
        await expect(picker(page).locator("option", { hasText: "Commerzbank" })).toHaveCount(0);
        await page.goto(`/accounts?account=${girokonto}`);
        await expect(picker(page).locator("option:checked")).toHaveText(FIRST_ACCOUNT);

        await page.goto("/budget?view=germany");
        await expect(page.getByRole("navigation", { name: "Budget view" })).toHaveCount(0);
        await expect(
          page.getByText(/Amounts are in USD\./).filter({ visible: true }).first(),
        ).toBeVisible();

        await page.goto("/transactions");
        const accounts = page.getByRole("combobox", { name: "Account", exact: true });
        await expect(accounts.locator("option", { hasText: "Girokonto" })).toHaveCount(0);

        // First run's page still opens by its address, and hides them too.
        await page.goto("/setup/accounts");
        const added = page.getByRole("list", { name: "Your accounts" });
        await expect(added).toContainText("Chase Checking · Ending 1111");
        await expect(page.locator("body")).not.toContainText(/Commerzbank|Girokonto|German/);
        await expectNoSidewaysScroll(page);
        await picture(page, shotName("cty-09-setup-accounts-us-only", width));
      } finally {
        await switchTo(page, "US and Germany", width);
      }

      // Nothing was deleted: the account, its rows and the views are all back. The
      // last account viewed is now Sandbox Card, so the Girokonto is opened by address.
      await page.goto(`/accounts?account=${girokonto}`);
      await expect(picker(page).locator("option:checked")).toHaveText(GIROKONTO);
      await expect(page.getByText(/Amounts are in EUR/)).toBeVisible();
      await page.goto("/budget");
      await expect(page.getByRole("navigation", { name: "Budget view" })).toBeVisible();
      await page.goto("/setup/accounts");
      await expect(page.getByRole("list", { name: "Your accounts" })).toContainText(
        "Commerzbank Girokonto · Ending 3333",
      );
    });
  });
}
