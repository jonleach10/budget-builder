import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "./test.ts";
import { signInThroughPages } from "../signIn.ts";
import { NEW_OWNER } from "../users.ts";
import { expectAccessible } from "./accessibilityScan.ts";
import {
  DESKTOP,
  expectFillsWidth,
  expectNoSidewaysScroll,
  openMenu,
  PHONE,
} from "./widths.ts";

// Starts signed out, not with the owner's saved session.
test.use({ storageState: { cookies: [], origins: [] } });

/** The step shows only until the new owner chooses, so a later shot can't reach it. */
async function picture(page: Page, name: string): Promise<void> {
  const folder = process.env.SANDBOX_SHOT_DIR ?? "sandbox/.shots";
  mkdirSync(folder, { recursive: true });
  // Next's dev badge floats over the page, and it isn't part of the app.
  await page.addStyleTag({ content: "nextjs-portal { display: none; }" });
  await page.screenshot({ path: join(folder, `${name}.png`), animations: "disabled" });
}

// CTY-01. One sign-in, because a second within 30 seconds would reuse the same code,
// and the step is asked once, so each screen is checked at both widths as it comes.
test("a new owner chooses US Only once, before any screen", async ({
  page,
}) => {
  await page.setViewportSize(DESKTOP);
  await signInThroughPages(page, NEW_OWNER);

  await expect(page).toHaveURL(/\/setup$/);
  await expect(page.getByRole("heading", { name: "Choose Your Countries" })).toBeVisible();
  await expect(page).toHaveTitle("Choose Your Countries · Budget Builder");
  await expect(page.getByRole("radio")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Continue" })).toBeDisabled();
  await picture(page, "cty-01-setup-laptop");
  await expectAccessible(page, "Choose Your Countries");

  // Every app screen waits for the choice.
  await page.goto("/budget");
  await expect(page).toHaveURL(/\/setup$/);

  // On a phone, the tiles and Continue fill the width.
  await page.setViewportSize(PHONE);
  await page.getByText("US Only", { exact: true }).click();
  await expect(page.getByRole("radio", { name: /^US Only/ })).toBeChecked();
  const continueButton = page.getByRole("button", { name: "Continue" });
  await expect(continueButton).toBeEnabled();
  await expectFillsWidth(page.locator("label").filter({ has: page.getByRole("radio") }).first());
  await expectFillsWidth(continueButton);
  await expectNoSidewaysScroll(page);
  await picture(page, "cty-01-setup-chosen-phone");
  await expectAccessible(page, "Choose Your Countries");

  await continueButton.click();

  // Next comes Add Your Accounts, offering the Chase types alone, at both widths.
  await page.waitForURL(({ pathname }) => pathname === "/setup/accounts");
  await expect(page.getByRole("heading", { name: "Add Your Accounts" })).toBeVisible();
  await expect(page).toHaveTitle("Add Your Accounts · Budget Builder");
  for (const viewport of [PHONE, DESKTOP]) {
    await page.setViewportSize(viewport);
    await expect(page.getByLabel("Account Type").locator("option")).toHaveText([
      "Chase Checking",
      "Chase Savings",
      "Chase Credit Card",
    ]);
    await expect(page.locator("body")).not.toContainText(/Commerzbank|Germany|German/);
    await expectNoSidewaysScroll(page);
    await expectAccessible(page, "Add Your Accounts");
    if (viewport === PHONE) {
      await expectFillsWidth(page.getByRole("button", { name: "Add Account" }));
      await expectFillsWidth(page.getByRole("link", { name: "Skip for Now" }));
      await picture(page, "cty-01-setup-accounts-phone");
    } else {
      await picture(page, "cty-01-setup-accounts-laptop");
    }
  }

  await page.getByRole("link", { name: "Skip for Now" }).click();
  await page.waitForURL(({ pathname }) => pathname === "/");
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Budget view" })).toHaveCount(0);

  // On a phone, the Overview has no switcher either, and the menu names no country.
  await page.setViewportSize(PHONE);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Budget view" })).toHaveCount(0);
  const menu = await openMenu(page);
  await expect(menu).not.toContainText(/Commerzbank|Germany|German|Combined/);
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expectNoSidewaysScroll(page);
  await page.setViewportSize(DESKTOP);

  // Asked once: the step sends an owner who has chosen home.
  await page.goto("/setup");
  await page.waitForURL(({ pathname }) => pathname === "/");
});
