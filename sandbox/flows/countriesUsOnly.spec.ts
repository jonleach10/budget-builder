import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { generateStatements } from "../generate.ts";
import { sessionFile } from "../users.ts";

// The US Only owner: Chase accounts alone, and a year of their rows.
test.use({ storageState: sessionFile("us-only-owner") });

/** Any trace of Germany a screen could show. "Euro" in Chase's own bank text isn't one. */
const GERMANY = /Germany|German|Commerzbank|Girokonto|Combined|\bEUR\b/;

const CHASE_ACCOUNTS = [
  "Sandbox Card · Ending 2222",
  "Sandbox Checking · Ending 1111",
  "Sandbox Savings · Ending 4444",
];

/** Such as "2026-10", in UTC as the app reads it. */
function lastMonth(): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1))
    .toISOString()
    .slice(0, 7);
}

async function picture(page: Page, name: string): Promise<void> {
  const folder = process.env.SANDBOX_SHOT_DIR ?? "sandbox/.shots";
  mkdirSync(folder, { recursive: true });
  // Next's dev badge floats over the page, and it isn't part of the app.
  await page.addStyleTag({ content: "nextjs-portal { display: none; }" });
  await page.screenshot({ path: join(folder, `${name}.png`), animations: "disabled" });
}

async function bodyText(page: Page): Promise<string> {
  return page.locator("body").innerText();
}

// CTY-02 and CTY-03.
for (const path of ["/", "/budget"]) {
  test(`${path} has one view, and an old Germany or Combined address shows the US`, async ({
    page,
  }) => {
    for (const view of ["", "?view=germany", "?view=combined"]) {
      await page.goto(`${path}${view}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByRole("navigation", { name: "Budget view" })).toHaveCount(0);
      await expect(page.getByText(/Amounts are in USD\./).first()).toBeVisible();
      await expect(page.getByRole("link", { name: "Previous month" }).first()).toBeVisible();
      expect(await bodyText(page)).not.toMatch(GERMANY);
    }
    await picture(page, `cty-0${path === "/" ? 2 : 3}-${path === "/" ? "overview" : "budget"}`);
  });
}

// CTY-04.
test("Accounts offers the Chase accounts alone, and an unknown account falls back", async ({
  page,
}) => {
  await page.goto("/accounts");
  const picker = page.getByRole("combobox", { name: "Account" });
  await expect(picker.locator("option")).toHaveText(CHASE_ACCOUNTS);
  await expect(picker).toHaveValue(/.+/);
  expect(await bodyText(page)).not.toMatch(GERMANY);

  await page.goto("/accounts?account=00000000-0000-4000-8000-000000000000");
  await expect(picker.locator("option:checked")).toHaveText(CHASE_ACCOUNTS[0]);
  await picture(page, "cty-04-accounts");

  // Add Account offers the Chase types alone.
  await page.getByRole("button", { name: "Add Account" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Account Type").locator("option")).toHaveText([
    "Chase Checking",
    "Chase Savings",
    "Chase Credit Card",
  ]);
  expect(await dialog.innerText()).not.toMatch(GERMANY);
  await picture(page, "cty-04-add-account");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
});

// CTY-05.
test("Transactions shows Chase rows alone, with a Chase row's original in euros", async ({
  page,
}) => {
  await page.goto(`/transactions?month=${lastMonth()}`);
  await expect(page.getByRole("heading", { name: "Transactions" })).toBeVisible();

  const accounts = page.getByRole("combobox", { name: "Account", exact: true });
  await expect(accounts.locator("option")).toHaveText([
    "All Accounts",
    "Sandbox Card",
    "Sandbox Checking",
    "Sandbox Savings",
  ]);
  // A Chase card used abroad still shows what the bank recorded.
  await expect(page.getByText(/€11\.90/).first()).toBeVisible();
  expect(await bodyText(page)).not.toMatch(GERMANY);
  await picture(page, "cty-05-transactions");
});

// CTY-06.
test("the Review inbox and Rules show no trace of Germany", async ({ page }) => {
  for (const path of [
    "/review",
    "/review?section=no-merchant",
    "/review?section=transfers",
    "/review?section=duplicates",
    "/rules",
  ]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await bodyText(page), path).not.toMatch(GERMANY);
  }
});

// CTY-07.
test("Import names Chase alone and refuses a Commerzbank file, saying how to turn Germany on", async ({
  page,
}) => {
  await page.goto("/import");
  await expect(
    page.getByText("Add Chase CSV files. Rows already stored are skipped, and the files aren't kept."),
  ).toBeVisible();

  const today = new Date().toLocaleDateString("en-CA");
  const german = generateStatements(today).find(({ name }) => name.startsWith("DE"));
  if (german === undefined) throw new Error("The generator wrote no Commerzbank file.");
  await page.locator('input[type="file"]').setInputFiles({
    name: german.name,
    mimeType: "text/csv",
    buffer: Buffer.from(german.text),
  });
  await page.getByRole("button", { name: "Import", exact: true }).click();

  await expect(
    page.getByText(
      `${german.name} is a Commerzbank statement, and German accounts are off. Nothing was stored. To import it, switch to US and Germany under Countries in Settings, then import the file again.`,
    ),
  ).toBeVisible();
  await picture(page, "cty-07-import-refused");
});

// CTY-08.
test("Settings shows US Only, and names Germany only in the switch", async ({ page }) => {
  await page.goto("/settings");
  await expect(page.getByText("Categories group spending in the US budget.")).toBeVisible();
  await expect(page.getByText("Every budget and amount uses this currency.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Switch to US and Germany..." })).toBeVisible();

  const text = await bodyText(page);
  expect(text.replaceAll("Switch to US and Germany...", "")).not.toMatch(GERMANY);
  await picture(page, "cty-08-settings");
});
