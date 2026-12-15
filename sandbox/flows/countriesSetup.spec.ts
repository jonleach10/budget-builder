import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { signInThroughPages } from "../signIn.ts";
import { NEW_OWNER } from "../users.ts";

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

// CTY-01. One sign-in, because a second within 30 seconds would reuse the same code.
test("a new owner chooses US Only once, before any screen", async ({ page }) => {
  await signInThroughPages(page, NEW_OWNER);

  await expect(page).toHaveURL(/\/setup$/);
  await expect(page.getByRole("heading", { name: "Choose Your Countries" })).toBeVisible();
  await expect(page.getByRole("radio")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Continue" })).toBeDisabled();
  await picture(page, "cty-01-setup-laptop");

  // Every app screen waits for the choice.
  await page.goto("/budget");
  await expect(page).toHaveURL(/\/setup$/);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByText("US Only", { exact: true }).click();
  await expect(page.getByRole("radio", { name: /^US Only/ })).toBeChecked();
  await expect(page.getByRole("button", { name: "Continue" })).toBeEnabled();
  await picture(page, "cty-01-setup-chosen-phone");
  await page.setViewportSize({ width: 1280, height: 800 });

  await page.getByRole("button", { name: "Continue" }).click();

  // Next comes Add Your Accounts, offering the Chase types alone.
  await page.waitForURL(({ pathname }) => pathname === "/setup/accounts");
  await expect(page.getByRole("heading", { name: "Add Your Accounts" })).toBeVisible();
  await expect(page.getByLabel("Account Type").locator("option")).toHaveText([
    "Chase Checking",
    "Chase Savings",
    "Chase Credit Card",
  ]);
  await expect(page.locator("body")).not.toContainText(/Commerzbank|Germany|German/);
  await picture(page, "cty-01-setup-accounts-laptop");

  await page.getByRole("link", { name: "Skip for Now" }).click();
  await page.waitForURL(({ pathname }) => pathname === "/");
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Budget view" })).toHaveCount(0);

  // Asked once: the step sends an owner who has chosen home.
  await page.goto("/setup");
  await page.waitForURL(({ pathname }) => pathname === "/");
});
