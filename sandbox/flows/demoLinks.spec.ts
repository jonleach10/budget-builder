import { buildDemo, DEMO, serveDemo } from "./demoSite.ts";
import { expect, test, type Locator } from "./test.ts";

/**
 * DEMO-05. Every link on a screen when it opens leads to its page, however a visitor reaches for it.
 *
 * Next can fetch a page ahead, once somebody reaches for its link. In a static build that
 * fetch gets the web page instead of its data and never ends, and then the link is dead. So
 * these rest on a link before they press it, as a person does. Playwright's own click
 * doesn't, and passed while the links were dead for every visitor.
 */

/** Each screen, and how many links it has beside the menu's when it opens. */
const SCREENS = { "": 5, "/budget": 5, "/transactions": 2, "/review": 4, "/import": 0 };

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

/** The links that lead away from the page. The menu marks the page's own, and other links say so aloud. */
const LINKS =
  'a[href^="/"]:not([target="_blank"]):not([aria-current="page"]):not([data-active="true"]):visible';

for (const [name, reach] of Object.entries(REACHES)) {
  test(`DEMO-05 every link opens its page after a rest on it, with ${name}`, async ({ page }) => {
    test.setTimeout(180_000);
    const wrong = await serveDemo(page);
    for (const [screen, own] of Object.entries(SCREENS)) {
      // Until the network is quiet, so a link that comes late is counted too.
      await page.goto(`${DEMO}${screen}`, { waitUntil: "networkidle" });
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      // By place, because two links can share an address, as the menu's and the notice's do.
      const addresses = await page.locator(LINKS).evaluateAll((links) => links.map((link) => link.getAttribute("href") ?? ""));
      if (screen === "") expect(addresses.filter((address) => address.endsWith("/review"))).toHaveLength(2);
      // The menu has the other four. A link the screen lost, or gained, shows here.
      expect(addresses, screen).toHaveLength(Object.keys(SCREENS).length - 1 + own);
      for (const [place, address] of addresses.entries()) {
        await page.goto(`${DEMO}${screen}`);
        const link = page.locator(LINKS).nth(place);
        await expect(link).toHaveAttribute("href", address);
        await reach(link);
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
