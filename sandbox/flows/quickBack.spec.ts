import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { holdNextSave } from "./heldSaves.ts";
import { expect, test, type Locator, type Page } from "./test.ts";
import { shotName, WIDTHS } from "./widths.ts";

/**
 * NAV-05: Back before the router has taken in the address of a view or a tab. Those show
 * at once. The router is a moment behind after a click, and for as long as a save runs.
 */

/** Only on request, for a PR's Proof. */
async function picture(page: Page, name: string): Promise<void> {
  const folder = process.env.SANDBOX_SHOT_DIR;
  if (!folder) return;
  mkdirSync(folder, { recursive: true });
  // Next's dev badge floats over the page, and it isn't part of the app.
  await page.addStyleTag({ content: "nextjs-portal { display: none; }" });
  await page.screenshot({ path: join(folder, `${name}.png`), animations: "disabled" });
}

/** The click and Back in one go, with no time for the router in between. */
const clickThenBack = (link: Locator) =>
  link.evaluate((element) => {
    (element as HTMLElement).click();
    window.history.back();
  });

const viewLinks = (page: Page) => page.getByRole("navigation", { name: "Budget view" });
const lit = (links: Locator) => links.locator("[aria-current=page]");

/** The address, the switcher and the figures name the same view. */
async function expectView(page: Page, name: "US" | "Germany" | "Combined"): Promise<void> {
  await expect(page).toHaveURL(new RegExp(`view=${name.toLowerCase()}`));
  await expect(lit(viewLinks(page))).toHaveText(name);
  await expect(page.getByText(`Amounts are in ${name === "Germany" ? "EUR" : "USD"}.`)).toBeVisible();
}

for (const width of WIDTHS) {
  test.describe(`on a ${width.name}`, () => {
    test.use({ viewport: width.viewport });

    test("NAV-05 Back straight after a view shows the view before it", async ({ page }) => {
      await page.goto("/budget?view=us", { waitUntil: "networkidle" });
      await viewLinks(page).getByRole("link", { name: "Germany" }).click();
      await expectView(page, "Germany");

      await clickThenBack(viewLinks(page).getByRole("link", { name: "Combined" }));
      await expectView(page, "Germany");
      await picture(page, shotName("nav-05-back", width));

      await page.goForward();
      await expectView(page, "Combined");
      await page.goBack();
      await expectView(page, "Germany");
      await page.goBack();
      await expectView(page, "US");
    });
  });
}

test("NAV-05 Back and Forward show the address's view while a save runs", async ({ page }) => {
  await page.goto("/budget?view=germany", { waitUntil: "networkidle" });
  const links = viewLinks(page);
  // It sends what's stored, so nothing changes. Until its reply, the router stands still.
  const save = await holdNextSave(page);
  await page.getByRole("button", { name: "Save Budget" }).filter({ visible: true }).click();
  await save.sent;

  await links.getByRole("link", { name: "Combined" }).click();
  await expectView(page, "Combined");
  await links.getByRole("link", { name: "US" }).click();
  await expectView(page, "US");
  await page.goBack();
  await expectView(page, "Combined");
  await page.goBack();
  await expectView(page, "Germany");
  await page.goForward();
  await expectView(page, "Combined");

  await save.send();
  await expectView(page, "Combined");
});

test("NAV-05 Back straight after a tab of the Review Inbox shows the tab before it", async ({ page }) => {
  await page.goto("/review?section=no-merchant", { waitUntil: "networkidle" });
  const tabs = page.getByRole("navigation", { name: "Review sections" });
  await expect(lit(tabs)).toContainText("No Merchant");

  await clickThenBack(tabs.getByRole("link", { name: /^Possible Transfers/ }));

  await expect(page).toHaveURL(/section=no-merchant/);
  await expect(lit(tabs)).toContainText("No Merchant");
});
