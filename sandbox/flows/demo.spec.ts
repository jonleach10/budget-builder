import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "./test.ts";
import { expectNoSidewaysScroll, shotName, WIDTHS } from "./widths.ts";

/**
 * DEMO-05. The demo is files only, so this builds them and answers the browser from
 * them. Nothing else may be asked for, and nothing of the app's server side may be in them.
 */

const BUILT = "demo/out";

/** No server listens here. The browser takes it for a safe address, as the demo's own will be. */
const DEMO = "http://localhost:3199";

/** A call to a server action names it by a long ID. The rest is a database, a report or the real log in. */
const SERVER_TRACES = /createServerReference\)?\("[0-9a-f]{20,}"|supabase|sentry|requireSession/i;

test.use({ storageState: { cookies: [], origins: [] } });

test.beforeAll(() => {
  test.setTimeout(180_000);
  execFileSync("npm", ["run", "demo:build"], { stdio: "pipe" });
});

/** As a host of static files finds the one for an address. */
function fileFor(address: string): string | undefined {
  const path = join(BUILT, decodeURIComponent(address));
  return [path, `${path}.html`, join(path, "index.html")].find(
    (option) => existsSync(option) && statSync(option).isFile(),
  );
}

/** Gives the demo's files to the page, and lists anything it asks for elsewhere and every error. */
async function serveDemo(page: Page): Promise<string[]> {
  const wrong: string[] = [];
  page.on("pageerror", (error) => wrong.push(error.message));
  page.on("console", (message) => message.type() === "error" && wrong.push(message.text()));
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== DEMO) {
      wrong.push(url.href);
      return route.abort();
    }
    const file = fileFor(url.pathname);
    return file === undefined ? route.fulfill({ status: 404 }) : route.fulfill({ path: file });
  });
  return wrong;
}

/** Every link of the demo's own that is on screen now goes to a page that was built. */
async function expectBuiltLinks(page: Page): Promise<void> {
  const addresses = await page
    .locator('a[href^="/"]')
    .evaluateAll((links) => links.map((link) => new URL((link as HTMLAnchorElement).href).pathname));
  expect(addresses.length).toBeGreaterThan(3);
  expect([...new Set(addresses)].filter((path) => fileFor(path) === undefined)).toEqual([]);
}

const spent = (page: Page) =>
  page.getByRole("region", { name: "Month summary" }).getByText("Spent", { exact: true }).locator("xpath=following-sibling::*");

test("DEMO-05 the built demo holds no trace of the app's server side", () => {
  const files = readdirSync(BUILT, { recursive: true, encoding: "utf8" }).filter((file) =>
    /\.(js|html|txt|css)$/.test(file),
  );
  expect(files).toContain("index.html");
  const found = files.filter((file) => SERVER_TRACES.test(readFileSync(join(BUILT, file), "utf8")));
  expect(found).toEqual([]);
});

for (const width of WIDTHS) {
  test(`DEMO-05 a visitor sees the Overview on sample data, on ${width.name}`, async ({ page, context }) => {
    await page.setViewportSize(width.viewport);
    const wrong = await serveDemo(page);

    await page.goto(DEMO);
    await expect(page.getByRole("heading", { level: 1, name: "Overview" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Demo" })).toContainText("sample data");
    await expect(page.getByRole("link", { name: "View the Code" })).toBeVisible();
    await expect(page.getByRole("link", { name: "US", exact: true })).toHaveAttribute("aria-current", "page");
    await expect(spent(page)).toHaveText(/^\$[1-9]/);
    await expectNoSidewaysScroll(page);
    await expectBuiltLinks(page);
    mkdirSync("sandbox/.shots", { recursive: true });
    await page.screenshot({ path: join("sandbox/.shots", `${shotName("demo-overview", width)}.png`) });

    await page.getByRole("link", { name: "Germany", exact: true }).click();
    await expect(spent(page)).toHaveText(/^€[1-9]/);
    await page.getByRole("link", { name: "Combined", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Since Last Month" })).toBeVisible();

    const thisMonth = await spent(page).innerText();
    await page.getByRole("link", { name: /^Previous month/ }).click();
    await expect(spent(page)).not.toHaveText(thisMonth);
    await expect(page.getByRole("link", { name: "Combined", exact: true })).toHaveAttribute("aria-current", "page");

    expect(wrong).toEqual([]);
    // The app keeps whether its sidebar is open. The demo keeps nothing.
    await page.keyboard.press("ControlOrMeta+b");
    expect(await context.cookies()).toEqual([]);
    expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
  });
}

test("DEMO-05 on the first and the last day of a month, the demo opens on the month before, with no date to come", async ({ page }) => {
  await serveDemo(page);
  for (const day of ["2027-01-01T00:30:00", "2027-01-31T23:30:00"]) {
    // No zone, so it's that time where the browser is.
    await page.clock.setFixedTime(new Date(day));
    await page.goto(DEMO);
    await expect(page.locator("header", { has: page.getByRole("heading", { level: 1 }) })).toContainText("December 2026");
    await expect(spent(page)).toHaveText(/^\$[1-9]/);
    await expect(page.getByText("As of Dec 4", { exact: true })).toBeVisible();
  }
});

test("DEMO-05 inside another page, the bar offers the full screen, and the sample data stays named", async ({ page }) => {
  await serveDemo(page);
  await page.goto(`${DEMO}/?embed`);
  await expect(page.getByRole("link", { name: "Open Full Screen" })).toHaveAttribute("target", "_blank");
  await expect(page.getByRole("link", { name: "View the Code" })).toHaveCount(0);

  await page.getByRole("link", { name: /^Previous month/ }).click();
  await expect(page).not.toHaveURL(/embed/);
  await expect(page.getByRole("link", { name: "Open Full Screen" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Demo" })).toContainText("sample data");
});
