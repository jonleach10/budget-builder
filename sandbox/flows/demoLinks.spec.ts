import { buildDemo, DEMO, serveDemo } from "./demoSite.ts";
import { expect, test, type Locator, type Page } from "./test.ts";

/**
 * DEMO-05. Every link of the demo opens its page, however a visitor reaches for it.
 *
 * Next can fetch a page ahead, once somebody reaches for its link. In a static build that
 * fetch gets the web page instead of its data and never ends, and then the link is dead. So
 * these rest on a link before they press it, as a person does. Playwright's own click
 * doesn't, and passed while the links were dead for every visitor.
 */

const SCREENS = ["", "/budget", "/transactions", "/review", "/import"];

/** In milliseconds. The fetch ahead starts within a few. */
const REST = 250;

const REACHES: Record<string, (link: Locator) => Promise<void>> = {
  "the mouse": async (link) => {
    await link.hover();
    await link.page().waitForTimeout(REST);
    await link.click();
  },
  "the keyboard": async (link) => {
    await link.focus();
    await link.page().waitForTimeout(REST);
    await link.press("Enter");
  },
  "a finger": async (link) => {
    await link.dispatchEvent("touchstart");
    await link.page().waitForTimeout(REST);
    await link.click();
  },
};

test.use({ storageState: { cookies: [], origins: [] } });

test.beforeAll(buildDemo);

/** The addresses this screen links to, apart from its own. */
const addressesFrom = (page: Page) =>
  page.locator('a[href^="/"]:not([target="_blank"]):visible').evaluateAll((links) => {
    const addresses = new Map<string, string>();
    for (const link of links) {
      const address = link.getAttribute("href") ?? "";
      const { pathname } = new URL(address, location.href);
      // The links on rows differ only in which row, so one stands for all of them.
      const kind = link.closest("tr") === null ? address : `${pathname} from a row`;
      if (link.getAttribute("aria-current") !== "page" && !addresses.has(kind)) addresses.set(kind, address);
    }
    return [...addresses.values()];
  });

for (const [name, reach] of Object.entries(REACHES)) {
  test(`DEMO-05 every link opens its page after a rest on it, with ${name}`, async ({ page }) => {
    test.setTimeout(180_000);
    const wrong = await serveDemo(page);
    for (const screen of SCREENS) {
      await page.goto(`${DEMO}${screen}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      const addresses = await addressesFrom(page);
      // The menu alone has the other four screens.
      expect(addresses.length, screen).toBeGreaterThanOrEqual(SCREENS.length - 1);
      for (const address of addresses) {
        await page.goto(`${DEMO}${screen}`);
        await reach(page.locator(`a[href="${address}"]:visible`).first());
        await expect(page, `from ${screen || "the Overview"}`).toHaveURL(new URL(address, DEMO).href);
      }
    }
    expect(wrong).toEqual([]);
  });
}

test("DEMO-05 reaching for a link asks for nothing", async ({ page }) => {
  const wrong = await serveDemo(page);
  await page.goto(DEMO);
  await expect(page.getByRole("heading", { level: 1, name: "Overview" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  const asked: string[] = [];
  page.on("request", (request) => asked.push(request.url()));
  const link = page.getByRole("link", { name: "Import", exact: true });
  await link.hover();
  await link.focus();
  await page.waitForTimeout(2 * REST);
  expect(asked).toEqual([]);
  expect(wrong).toEqual([]);
});

test("DEMO-05 a click that comes just as the code starts still opens its page", async ({ page }) => {
  const wrong = await serveDemo(page);
  // As over a slow line, so the click can land before, while and after the code starts.
  await page.route(/\.js$/, async (route) => {
    await new Promise((done) => setTimeout(done, 60));
    await route.fallback();
  });
  for (const wait of [0, 20, 40, 60, 80, 100, 120, 150]) {
    await page.goto(DEMO, { waitUntil: "commit" });
    await page.waitForTimeout(wait);
    await page.getByRole("link", { name: "Import", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Import" }), `after ${wait} ms`).toBeVisible();
  }
  expect(wrong).toEqual([]);
});
