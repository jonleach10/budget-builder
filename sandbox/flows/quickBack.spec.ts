import { expect, test, type Locator } from "./test.ts";

/**
 * NAV-05: Back in the same moment as a click on a view or a tab. Those show at once,
 * and the router takes in their address a moment later, so Back can come in between.
 */

/** The click and Back in one go, with no time for the router in between. */
const clickThenBack = (link: Locator) =>
  link.evaluate((element) => {
    (element as HTMLElement).click();
    window.history.back();
  });

test("NAV-05 Back straight after a view shows the view before it", async ({ page }) => {
  await page.goto("/budget?view=us", { waitUntil: "networkidle" });
  const views = page.getByRole("navigation", { name: "Budget view" });
  const current = views.locator("[aria-current=page]");
  await views.getByRole("link", { name: "Germany" }).click();
  await expect(page).toHaveURL(/view=germany/);
  await expect(current).toHaveText("Germany");
  await expect(page.getByText("Amounts are in EUR.")).toBeVisible();

  await clickThenBack(views.getByRole("link", { name: "Combined" }));

  await expect(page).toHaveURL(/view=germany/);
  await expect(current).toHaveText("Germany");
  await expect(page.getByText("Amounts are in EUR.")).toBeVisible();

  // Forward still opens the view that was left, and Back the first one.
  await page.goForward();
  await expect(current).toHaveText("Combined");
  await page.goBack();
  await expect(current).toHaveText("Germany");
  await page.goBack();
  await expect(current).toHaveText("US");
});

test("NAV-05 Back straight after a tab of the Review Inbox shows the tab before it", async ({ page }) => {
  await page.goto("/review?section=no-merchant", { waitUntil: "networkidle" });
  const tabs = page.getByRole("navigation", { name: "Review sections" });
  const current = tabs.locator("[aria-current=page]");
  await expect(current).toContainText("No Merchant");

  await clickThenBack(tabs.getByRole("link", { name: /^Possible Transfers/ }));

  await expect(page).toHaveURL(/section=no-merchant/);
  await expect(current).toContainText("No Merchant");
});
