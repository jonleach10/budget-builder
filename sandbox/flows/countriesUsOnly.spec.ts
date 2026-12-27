import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "./test.ts";
import { generateStatements } from "../generate.ts";
import { sessionFile } from "../users.ts";
import {
  expectFillsWidth,
  expectNoSidewaysScroll,
  openFromMenu,
  openMenu,
  PHONE,
  shotName,
  skipUnlessTouchOnly,
  TOUCH_PHONE,
  WIDTHS,
} from "./widths.ts";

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

/** The text a person can see: a phone's hidden table and closed menu aren't in it. */
async function bodyText(page: Page): Promise<string> {
  return page.locator("body").innerText();
}

for (const width of WIDTHS) {
  test.describe(`on a ${width.name}`, () => {
    test.use({ viewport: width.viewport });
    const phone = width.name === "phone";

    // CTY-02 and CTY-03.
    for (const path of ["/", "/budget"]) {
      test(`${path} has one view, and an old Germany or Combined address shows the US`, async ({
        page,
      }) => {
        for (const view of ["", "?view=germany", "?view=combined"]) {
          await page.goto(`${path}${view}`);
          await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
          await expect(page.getByRole("navigation", { name: "Budget view" })).toHaveCount(0);
          await expect(
            page.getByText(/Amounts are in USD\./).filter({ visible: true }).first(),
          ).toBeVisible();
          await expect(page.getByRole("link", { name: "Previous month" }).first()).toBeVisible();
          expect(await bodyText(page)).not.toMatch(GERMANY);
          await expectNoSidewaysScroll(page);
        }
        if (phone) {
          // The phone's menu lists the same screens, and names no country.
          const menu = await openMenu(page);
          await expect(menu.getByRole("link")).toHaveText([
            "Overview",
            "Budget",
            "Trips",
            "Accounts",
            "Recurring",
            "Transactions",
            "Review Inbox",
            "Import",
            "Rules",
            "Settings",
          ]);
          expect(await menu.innerText()).not.toMatch(GERMANY);
          await page.keyboard.press("Escape");
          await expect(menu).toBeHidden();
        }
        await picture(
          page,
          shotName(`cty-0${path === "/" ? 2 : 3}-${path === "/" ? "overview" : "budget"}`, width),
        );
      });
    }

    // CTY-04.
    test(`Accounts offers the Chase accounts alone, and an unknown account falls back`, async ({
      page,
    }) => {
      if (phone) {
        await page.goto("/");
        await openFromMenu(page, "Accounts");
      } else {
        await page.goto("/accounts");
      }
      const picker = page.getByRole("combobox", { name: "Account" });
      await expect(picker.locator("option")).toHaveText(CHASE_ACCOUNTS);
      await expect(picker).toHaveValue(/.+/);
      expect(await bodyText(page)).not.toMatch(GERMANY);

      await page.goto("/accounts?account=00000000-0000-4000-8000-000000000000");
      await expect(picker.locator("option:checked")).toHaveText(CHASE_ACCOUNTS[0]);
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("cty-04-accounts", width));

      // Add Account offers the Chase types alone.
      await page.getByRole("button", { name: "Add Account" }).click();
      const dialog = page.getByRole("dialog");
      await expect(dialog.getByLabel("Account Type").locator("option")).toHaveText([
        "Chase Checking",
        "Chase Savings",
        "Chase Credit Card",
      ]);
      expect(await dialog.innerText()).not.toMatch(GERMANY);
      if (phone) {
        await expectFillsWidth(dialog.getByRole("button", { name: "Add Account" }));
        await expectFillsWidth(dialog.getByRole("button", { name: "Cancel" }));
      }
      await picture(page, shotName("cty-04-add-account", width));
      await dialog.getByRole("button", { name: "Cancel" }).click();
      await expect(dialog).toBeHidden();
    });

    // CTY-05.
    test(`Transactions shows Chase rows alone, with a Chase row's original in euros`, async ({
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
      // A table on a desktop and cards on a phone; the other one is hidden.
      const rows = page.getByRole("region", { name: "Transactions" });
      await expect(rows).toHaveCount(1);
      if (phone) await expect(rows.getByRole("table")).toHaveCount(0);
      // A Chase card used abroad still shows what the bank recorded.
      await expect(rows.getByText(/€11\.90/).first()).toBeVisible();
      expect(await bodyText(page)).not.toMatch(GERMANY);
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("cty-05-transactions", width));
    });

    // CTY-06.
    test(`the Review inbox, Rules, Trips and Recurring show no trace of Germany`, async ({
      page,
    }) => {
      for (const path of [
        "/review",
        "/review?section=no-merchant",
        "/review?section=transfers",
        "/review?section=duplicates",
        "/review?section=reimbursements",
        "/rules",
        "/trips",
        "/recurring",
        // An address saved before the switch.
        "/recurring?view=germany",
      ]) {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        expect(await bodyText(page), path).not.toMatch(GERMANY);
        await expectNoSidewaysScroll(page);
      }

      // A year of rows, so there are charges on the page this read.
      await expect(page.getByRole("region", { name: "Recurring summary" })).toBeVisible();
      await expect(page.getByRole("navigation", { name: "Budget view" })).toHaveCount(0);
      expect(await bodyText(page)).not.toMatch(/€|Euro charges/);
      await picture(page, shotName("cty-06-recurring", width));
    });

    // CTY-08.
    test(`Settings shows US Only, and names Germany only in the switch`, async ({
      page,
    }) => {
      if (phone) {
        await page.goto("/");
        await openFromMenu(page, "Settings");
      } else {
        await page.goto("/settings");
      }
      await expect(page.getByText("Categories group spending in the US budget.")).toBeVisible();
      await expect(page.getByText("Every budget and amount uses this currency.")).toBeVisible();
      const button = page.getByRole("button", { name: "Switch to US and Germany..." });
      await expect(button).toBeVisible();
      if (phone) await expectFillsWidth(button);

      const text = await bodyText(page);
      expect(text.replaceAll("Switch to US and Germany...", "")).not.toMatch(GERMANY);
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("cty-08-settings", width));
    });
  });
}

// CTY-07, on a desktop: import is for a laptop.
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

// CTY-07, in a narrow laptop window: the file picker, naming Chase alone.
test.describe("in a narrow laptop window", () => {
  test.use({ viewport: PHONE });

  test("Import offers the file picker and names Chase alone", async ({ page }) => {
    await page.goto("/");
    await openFromMenu(page, "Import");
    await expect(
      page.getByText("Add Chase CSV files. Rows already stored are skipped, and the files aren't kept."),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Choose Files" })).toBeVisible();
    await expect(page.getByText("Import Works on a Laptop")).toBeHidden();
    expect(await bodyText(page)).not.toMatch(GERMANY);
    await expectNoSidewaysScroll(page);
    await picture(page, "cty-07-import-narrow");
  });
});

// CTY-07, on a touch phone: there's no file picker, so no bank is named at all.
test.describe("on a touch phone", () => {
  test.use(TOUCH_PHONE);

  test("Import says it works on a laptop, and names no German bank", async ({ page }) => {
    await page.goto("/");
    await skipUnlessTouchOnly(page);
    await openFromMenu(page, "Import");
    await expect(page.getByText("Import Works on a Laptop")).toBeVisible();
    await expect(page.getByRole("button", { name: "Choose Files" })).toHaveCount(0);
    expect(await bodyText(page)).not.toMatch(GERMANY);
    await expectNoSidewaysScroll(page);
    await picture(page, "cty-07-import-phone");

    await page.getByRole("link", { name: "Go to Review Inbox" }).click();
    await page.waitForURL(({ pathname }) => pathname === "/review");
  });
});
