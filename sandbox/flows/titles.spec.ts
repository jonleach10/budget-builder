import { expect, test, type Page } from "./test.ts";
import { openLogIn } from "../signIn.ts";
import { SECOND_USER } from "../users.ts";
import { openFromMenu, WIDTHS } from "./widths.ts";

/**
 * NAV-03. The setup screens' titles are checked where their flows already open
 * them: countriesSetup.spec.ts and setupUser.spec.ts.
 */

/** The sidebar's screens, in its order. */
const SCREENS = [
  ["Overview", "/overview"],
  ["Budget", "/budget"],
  ["Accounts", "/accounts"],
  ["Transactions", "/transactions"],
  ["Review Inbox", "/review"],
  ["Import", "/import"],
  ["Rules", "/rules"],
  ["Settings", "/settings"],
] as const;

async function expectTab(page: Page, screen: string): Promise<void> {
  await expect(page).toHaveTitle(`${screen} · Budget Builder`);
}

for (const [name, path] of SCREENS) {
  test(`NAV-03 ${path} opened by its address names its tab ${name}`, async ({ page }) => {
    await page.goto(path);
    await expectTab(page, name);
  });
}

for (const { name: width, viewport } of WIDTHS) {
  test(`NAV-03 each sidebar click renames the tab and is announced, on ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    // A click before React attaches is a full page load, which Next never announces.
    await page.goto("/overview", { waitUntil: "networkidle" });
    await expectTab(page, "Overview");

    // Ends on Overview, which is already open at the start.
    const [overview, ...others] = SCREENS;
    for (const [name] of [...others, overview]) {
      if (width === "phone") {
        await openFromMenu(page, name);
      } else {
        await page.getByRole("link", { name, exact: true }).click();
        await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
      }
      await expectTab(page, name);
      // What Next reads out to a screen reader after a click: the new title, or
      // the screen's heading when the title isn't in the page yet.
      await expect(page.locator("next-route-announcer").getByRole("alert")).toHaveText(
        new RegExp(`^${name}( · Budget Builder)?$`),
      );
    }

    await page.goBack();
    await expectTab(page, "Settings");
  });
}

test.describe("logged out", () => {
  // Starts signed out, not with the owner's saved session.
  test.use({ storageState: { cookies: [], origins: [] } });

  // Stops at Enter Code, so it uses up no code another flow needs.
  test("NAV-03 Log In and Enter Code name their tabs", async ({ page }) => {
    await openLogIn(page);
    await expectTab(page, "Log In");

    await page.getByLabel("Email").fill(SECOND_USER.email);
    await page.getByLabel("Password").fill(SECOND_USER.password);
    await page.getByRole("button", { name: "Log In" }).click();

    await page.waitForURL("**/login/mfa");
    await expectTab(page, "Enter Code");
  });
});
