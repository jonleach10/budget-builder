import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { openLogIn } from "../signIn.ts";
import { SECOND_USER } from "../users.ts";
import { expectAccessible } from "./accessibilityScan.ts";
import { crashInTheBrowser, letItWork } from "./browserCrashes.ts";
import { allowAll, refuse } from "./databaseFaults.ts";
import { expect, test, type Locator, type Page } from "./test.ts";
import { expectNoSidewaysScroll, openMenu, shotName, type Width, WIDTHS } from "./widths.ts";

/**
 * NAV-02 and ERR-05 to ERR-08: the pages for a crash and for an address that
 * isn't a screen. What a crash sends is ERR-09, in errorReports.spec.ts.
 */

const MODE = process.env.SANDBOX_MODE ?? "development";
/** Development mode builds a page before it opens. */
const SHOWS_WITHIN = MODE === "production" ? 5_000 : 20_000;

/** Made-up private text, which a crash in the browser quotes. */
const PLANTED_TEXT = "SAMPLE REWE Musterfrau 12.50 DE00123456780000001111";

const NOT_FOUND =
  "Page Not Found There's no page at this address. Check the address, or go to the Overview. Go to Overview";
const SCREEN_ERROR =
  "Something Went Wrong This page hit an error and can't be shown. Try again, or open another page. Try Again";
/** The plain page and the global one say the same. Only the global one is without the app's styles. */
const APP_ERROR =
  "Something Went Wrong Budget Builder hit an error and can't open. Try again, or come back in a few minutes. Try Again";

/** The screen's own area. The one around it also holds the button that opens the sidebar. */
function content(page: Page): Locator {
  return page.getByRole("main").last();
}

/** Every word it shows, and so nothing of the crash. */
async function expectOnlyWords(region: Locator, words: string): Promise<void> {
  await expect(region.getByRole("heading", { level: 1 })).toBeVisible({ timeout: SHOWS_WITHIN });
  await expect.poll(async () => (await region.innerText()).replace(/\s+/g, " ").trim()).toBe(words);
}

async function expectErrorPage(page: Page, region: Locator, words: string): Promise<void> {
  await expectOnlyWords(region, words);
  // In development mode Next opens its own report of the crash on top, and it takes the clicks.
  await page.addStyleTag({ content: "nextjs-portal { display: none; }" });
  // Next can still be adding the screen's own title after the page shows.
  await page.waitForLoadState("networkidle");
  await expect(page).toHaveTitle("Something Went Wrong · Budget Builder");
  await expectNoSidewaysScroll(page);
}

/** A crash in a screen leaves the sidebar, or the phone's menu, in place. */
async function expectScreenErrorPage(page: Page): Promise<void> {
  await expectErrorPage(page, content(page), SCREEN_ERROR);
  await expect(page.getByRole("button", { name: "Toggle Sidebar" }).filter({ visible: true })).toHaveCount(1);
}

/** A crash outside the screens leaves nothing else on the page. */
async function expectAppErrorPage(page: Page, kind: "plain" | "global"): Promise<void> {
  await expectErrorPage(page, page.locator("body"), APP_ERROR);
  await expect(page.locator("html[class]")).toHaveCount(kind === "global" ? 0 : 1);
}

async function tryAgain(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Try Again" }).click();
}

async function expectScreen(page: Page, name: string): Promise<void> {
  await expect(page.getByRole("heading", { level: 1, name, exact: true })).toBeVisible({ timeout: SHOWS_WITHIN });
  await expect(page).toHaveTitle(`${name} · Budget Builder`);
}

/** A title the error page added and left behind would show in the tab between two screens. */
async function expectOneTitle(page: Page): Promise<void> {
  await expect(page.locator("head > title")).toHaveCount(1);
}

/** The sidebar's screens marked as the one that's open. On a phone they're behind the menu. */
function selectedItems(page: Page): Locator {
  return page.locator('[data-sidebar="menu-button"][data-active="true"]');
}

async function clickInSidebar(page: Page, width: Width, screen: string): Promise<void> {
  if (width.name === "desktop") {
    await page.getByRole("link", { name: screen, exact: true }).click();
    return;
  }
  const menu = await openMenu(page);
  await menu.getByRole("link", { name: screen, exact: true }).click();
  await expect(menu).toBeHidden();
}

/** For a PR's Proof. */
async function picture(page: Page, name: string, width: Width): Promise<void> {
  const folder = process.env.SANDBOX_SHOT_DIR ?? "sandbox/.shots";
  mkdirSync(folder, { recursive: true });
  await page.screenshot({ path: join(folder, `${shotName(name, width)}.png`), animations: "disabled" });
}

test.afterEach(() => {
  allowAll();
});

for (const width of WIDTHS) {
  test.describe(`on a ${width.name}`, () => {
    test.use({ viewport: width.viewport });

    test("NAV-02 an address that isn't a screen says so, and links to the Overview", async ({ page }) => {
      const response = await page.goto("/no-such-page", { waitUntil: "networkidle" });

      expect(response?.status()).toBe(404);
      await expectOnlyWords(content(page), NOT_FOUND);
      await expect(page).toHaveTitle("Page Not Found · Budget Builder");
      await expect(page.getByRole("button", { name: "Toggle Sidebar" }).filter({ visible: true })).toHaveCount(1);
      await expect(selectedItems(page)).toHaveCount(0);
      await expectNoSidewaysScroll(page);
      await page.addStyleTag({ content: "nextjs-portal { display: none; }" });
      await picture(page, "not-found", width);

      await page.getByRole("link", { name: "Go to Overview" }).click();
      await expectScreen(page, "Overview");
      await expect(page).toHaveURL(({ pathname }) => pathname === "/");
    });

    test("ERR-05 the test error shows the error page, and Try Again asks the server again", async ({ page }) => {
      await page.goto("/test-error", { waitUntil: "networkidle" });
      await expectScreenErrorPage(page);
      await picture(page, "test-error", width);

      const asked = page.waitForResponse(
        (response) =>
          new URL(response.url()).pathname === "/test-error" && response.request().headers().rsc !== undefined,
      );
      await tryAgain(page);
      await (await asked).finished();
      await page.waitForLoadState("networkidle");
      // This one crashes every time, so the page stays.
      await expectScreenErrorPage(page);
    });

    test("ERR-06 a screen that crashes keeps the sidebar, and Try Again opens it once the cause has passed", async ({
      page,
    }) => {
      await page.goto("/import", { waitUntil: "networkidle" });
      refuse("reading the settings");

      await clickInSidebar(page, width, "Budget");
      await expectScreenErrorPage(page);
      await expect(page).toHaveURL(/\/budget$/);
      if (width.name === "desktop") await expect(selectedItems(page)).toHaveText(["Budget"]);
      await picture(page, "screen-error", width);

      allowAll();
      await tryAgain(page);
      await expectScreen(page, "Budget");
      await expectOneTitle(page);
    });

    test("ERR-06 leaving a screen that crashed names the tab after the next one", async ({ page }) => {
      await page.goto("/import", { waitUntil: "networkidle" });
      refuse("reading the settings");
      await clickInSidebar(page, width, "Budget");
      await expectScreenErrorPage(page);

      allowAll();
      await clickInSidebar(page, width, "Rules");
      await expectScreen(page, "Rules");
      await page.waitForLoadState("networkidle");
      await expect(page).toHaveTitle("Rules · Budget Builder");
      await expectOneTitle(page);
    });

    test("ERR-07 a crash in the signed-in layout shows the plain page, and Try Again opens the screen", async ({
      page,
    }) => {
      refuse("reading the settings");

      await page.goto("/budget", { waitUntil: "networkidle" });
      await expectAppErrorPage(page, "plain");
      await picture(page, "app-error", width);
      await expectAccessible(page, "App Error");

      allowAll();
      await tryAgain(page);
      await expectScreen(page, "Budget");
    });

    test("ERR-08 a crash of the whole app shows the global page, and Try Again opens the Overview", async ({
      page,
    }) => {
      await crashInTheBrowser(page, "the whole app", PLANTED_TEXT);

      await page.goto("/");
      await expectAppErrorPage(page, "global");
      await picture(page, "global-error", width);
      await expectAccessible(page, "Global Error");

      await letItWork(page);
      await tryAgain(page);
      await expectScreen(page, "Overview");
    });

    test.describe("logged out", () => {
      test.use({ storageState: { cookies: [], origins: [] } });

      test("NAV-02 and ERR-05 an unknown address and the test error open Log In, then Enter Code", async ({
        page,
      }) => {
        for (const address of ["/no-such-page", "/test-error"]) {
          await page.goto(address);
          await expect(page, address).toHaveURL(/\/login$/);
          await expect(page).toHaveTitle("Log In · Budget Builder");
        }

        // Stops at Enter Code, so it uses up no code another flow needs.
        await openLogIn(page);
        await page.getByLabel("Email").fill(SECOND_USER.email);
        await page.getByLabel("Password").fill(SECOND_USER.password);
        await page.getByRole("button", { name: "Log In" }).click();
        await page.waitForURL("**/login/mfa", { waitUntil: "networkidle" });

        for (const address of ["/no-such-page", "/test-error"]) {
          await page.goto(address);
          await expect(page, address).toHaveURL(/\/login\/mfa$/);
          await expect(page).toHaveTitle("Enter Code · Budget Builder");
        }
      });
    });
  });
}
