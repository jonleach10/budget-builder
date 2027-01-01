import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { BASE_PATH } from "../../features/demo/settings.ts";
import { expect, fillIn, test, type Page } from "./test.ts";
import { expectNoSidewaysScroll, shotName, WIDTHS } from "./widths.ts";

/**
 * DEMO-05. The demo is files only, so this builds them and answers the browser from
 * them. Nothing else may be asked for, and nothing of the app's server side may be in them.
 */

const BUILT = "demo/out";

/** No server listens here. The browser takes it for a safe address, as the portfolio's site is. */
const SITE = "http://localhost:3199";

/** The demo is a folder on that site, so an address outside the folder isn't the demo's. */
const DEMO = `${SITE}${BASE_PATH}`;

/** The page of the site that shows the demo in a frame. */
const AROUND = `${SITE}/budget-builder`;

/** A call to a server action names it by a long ID. The rest is a database, a report or the real log in. */
const SERVER_TRACES = /createServerReference\)?\("[0-9a-f]{20,}"|supabase|sentry|requireSession/i;

test.use({ storageState: { cookies: [], origins: [] } });

test.beforeAll(() => {
  test.setTimeout(180_000);
  execFileSync("npm", ["run", "demo:build"], { stdio: "pipe" });
});

/**
 * As the site finds the file for an address: /budget is budget.html. For the way back to the
 * first screen, Next asks for a file beside the folder, so the site keeps a copy of index.txt there.
 */
function fileFor(address: string): string | undefined {
  if (address === `${BASE_PATH}.txt`) return join(BUILT, "index.txt");
  if (address !== BASE_PATH && !address.startsWith(`${BASE_PATH}/`)) return undefined;
  const path = join(BUILT, decodeURIComponent(address.slice(BASE_PATH.length)));
  return [path, `${path}.html`, join(path, "index.html")].find(
    (option) => existsSync(option) && statSync(option).isFile(),
  );
}

/**
 * Gives the demo's files to the page, and lists anything it asks for elsewhere and every
 * error, a script that the page's policy refuses included. `around` is the page at AROUND.
 */
async function serveDemo(page: Page, around?: string): Promise<string[]> {
  // The sample data goes by the month, so a day of its own keeps every count the same. No zone: it's noon where the browser is.
  await page.clock.setFixedTime(new Date("2027-01-15T12:00:00"));
  const wrong: string[] = [];
  page.on("pageerror", (error) => wrong.push(error.message));
  page.on("console", (message) => message.type() === "error" && wrong.push(message.text()));
  // Some screens write the address themselves, which asks for no file. A reload would.
  page.on("framenavigated", (frame) => {
    const { origin, pathname, href } = new URL(frame.url());
    if (origin === SITE && href !== AROUND && fileFor(pathname) === undefined) wrong.push(`moved to ${href}`);
  });
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (around !== undefined && url.href === AROUND) return route.fulfill({ contentType: "text/html", body: around });
    const file = url.origin === SITE ? fileFor(url.pathname) : undefined;
    if (file !== undefined) return route.fulfill({ path: file });
    wrong.push(url.href);
    return url.origin === SITE ? route.fulfill({ status: 404 }) : route.abort();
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
  expect(files).toEqual(expect.arrayContaining(["index.html", "licenses.txt"]));
  const withText = (isIn: (text: string) => boolean) =>
    files.filter((file) => isIn(readFileSync(join(BUILT, file), "utf8")));
  expect(withText((text) => SERVER_TRACES.test(text))).toEqual([]);
  // The files go online, so they don't say where they were built.
  expect(withText((text) => text.includes(process.cwd()))).toEqual([]);
});

for (const width of WIDTHS) {
  test(`DEMO-05 a visitor sees the Overview on sample data, on ${width.name}`, async ({ page, context }) => {
    await page.setViewportSize(width.viewport);
    const wrong = await serveDemo(page);
    // This one opens on the day it runs, as a visitor does.
    await page.clock.setFixedTime(new Date());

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
    if (width.name === "desktop") {
      await expect(page.locator('div[data-side="left"][data-state]')).toHaveAttribute("data-state", "collapsed");
    }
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

test("DEMO-05 in a frame of the site's page, a visitor can use the demo, and it leaves the page alone", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const wrong = await serveDemo(
    page,
    `<h1>Budget Builder</h1><button>Before</button><p style="height:900px"></p>
     <iframe title="The demo" src="${BASE_PATH}?embed=1" style="width:1200px;height:750px"></iframe>`,
  );
  await page.goto(AROUND);
  const demo = page.frameLocator("iframe");
  await expect(demo.getByRole("heading", { level: 1, name: "Overview" })).toBeVisible();
  // It starts below the fold, so a focus or a scroll of its own would move the page.
  expect(await page.evaluate(() => [window.scrollY, document.activeElement?.tagName])).toEqual([0, "BODY"]);

  await demo.getByRole("link", { name: "Budget", exact: true }).click();
  await fillIn(demo.getByRole("row", { name: /Dining/ }).getByRole("textbox"), "500");
  await demo.getByRole("button", { name: "Save Budget" }).click();
  await expect(demo.getByText("Budget saved")).toBeVisible();
  // Back to the first screen, whose files have another name than its address.
  await demo.getByRole("link", { name: "Overview", exact: true }).click();
  await expect(demo.getByRole("heading", { level: 1, name: "Overview" })).toBeVisible();
  await expect(demo.getByRole("region", { name: "Month summary" })).toContainText("$4,205.00");
  await expect(demo.getByRole("link", { name: "Open Full Screen" })).toBeVisible();
  // The address has lost its ?embed by now, and the demo still knows that it's in a frame.
  await demo.locator("body").evaluate(() => window.location.reload());
  await expect(demo.getByRole("region", { name: "Month summary" })).toContainText("$4,025.00");
  await expect(demo.getByRole("link", { name: "Open Full Screen" })).toBeVisible();
  expect(page.url()).toBe(AROUND);
  expect(wrong).toEqual([]);
});

test("DEMO-05 pointing at a link asks for nothing, so a quick click can't get stuck behind it", async ({ page }) => {
  const wrong = await serveDemo(page);
  await page.goto(DEMO);
  await expect(spent(page)).toBeVisible();
  const asked: string[] = [];
  page.on("request", (request) => asked.push(request.url()));
  const link = page.getByRole("link", { name: "Import", exact: true });
  await link.hover();
  await link.focus();
  await page.waitForTimeout(500);
  expect(asked).toEqual([]);
  await link.click();
  await expect(page.getByRole("heading", { level: 1, name: "Import" })).toBeVisible();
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

test("DEMO-05 Back goes through a visitor's screens, months and views, one at a time", async ({ page }) => {
  const wrong = await serveDemo(page);
  await page.goto(DEMO);
  const month = page.getByRole("link", { name: /^Previous month/ }).locator("xpath=following-sibling::span");
  const germany = page.getByRole("link", { name: "Germany", exact: true });
  await germany.click();
  await page.getByRole("link", { name: /^Previous month/ }).click();
  await expect(month).toHaveText("November 2026");
  await openScreen(page, "Transactions");

  await page.goBack();
  await expect(page.getByRole("heading", { level: 1, name: "Overview" })).toBeVisible();
  await expect(month).toHaveText("November 2026");
  await page.goBack();
  await expect(month).toHaveText("December 2026");
  await expect(germany).toHaveAttribute("aria-current", "page");
  await page.goBack();
  await expect(page.getByRole("link", { name: "US", exact: true })).toHaveAttribute("aria-current", "page");
  expect(page.url()).toBe(DEMO);
  expect(wrong).toEqual([]);
});

test("DEMO-05 a screen that crashes says so, and the others still work", async ({ page }) => {
  await serveDemo(page);
  await page.goto(DEMO);
  await expect(spent(page)).toBeVisible();
  // Import makes its files as it's drawn, so this breaks that screen alone.
  await page.evaluate(() => {
    window.File = class {
      constructor() {
        throw new Error("Broken on purpose.");
      }
    } as unknown as typeof File;
  });
  await page.getByRole("link", { name: "Import", exact: true }).click();
  await expect(page.getByText("The demo stopped working. Reload the page to start it again.")).toBeVisible();
  await page.getByRole("link", { name: "Budget", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Budget" })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe(`${BASE_PATH}/budget`);
});

test("DEMO-05 each page refuses a script that isn't its own", async ({ page, blocked }) => {
  await serveDemo(page);
  const paths = ["", "/budget", "/transactions", "/review", "/import", "/404"];
  for (const [index, path] of paths.entries()) {
    await page.goto(`${DEMO}${path}`);
    const ran = await page.evaluate(() => {
      const script = document.createElement("script");
      script.textContent = "document.documentElement.dataset.foreign = 'ran'";
      document.head.append(script);
      return document.documentElement.dataset.foreign ?? null;
    });
    expect(ran, path).toBeNull();
    await expect.poll(() => blocked.length, path).toBe(index + 1);
  }
  // Each was refused on purpose.
  blocked.length = 0;
});

test("DEMO-05 inside another page, the bar offers the full screen, and the sample data stays named", async ({ page }) => {
  await serveDemo(page);
  await page.goto(`${DEMO}?embed`);
  const fullScreen = page.getByRole("link", { name: "Open Full Screen" });
  await expect(fullScreen).toHaveAttribute("target", "_blank");
  await expect(fullScreen).toHaveAttribute("href", BASE_PATH);
  await expect(page.getByRole("link", { name: "View the Code" })).toHaveCount(0);

  await page.getByRole("link", { name: /^Previous month/ }).click();
  await expect(page).not.toHaveURL(/embed/);
  await expect(page.getByRole("link", { name: "Open Full Screen" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Demo" })).toContainText("sample data");
});

/** Goes to another screen the way a visitor does, so the demo isn't started again. */
const openScreen = async (page: Page, name: string) => {
  await page.getByRole("link", { name, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
};

for (const width of WIDTHS) {
  test(`DEMO-02 Budget and Transactions open by their addresses, and fit on ${width.name}`, async ({ page }) => {
    await page.setViewportSize(width.viewport);
    const wrong = await serveDemo(page);
    for (const name of ["Budget", "Transactions"]) {
      await page.goto(`${DEMO}/${name.toLowerCase()}`);
      await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
      await expect(page.getByRole("region", { name: "Demo" })).toContainText("sample data");
      await expectNoSidewaysScroll(page);
      mkdirSync("sandbox/.shots", { recursive: true });
      await page.screenshot({ path: join("sandbox/.shots", `${shotName(`demo-${name.toLowerCase()}`, width)}.png`) });
    }
    expect(wrong).toEqual([]);
  });
}

test("DEMO-02 a month outside the sample data leads back to it, and to no page that isn't there", async ({ page }) => {
  const wrong = await serveDemo(page);
  for (const path of ["", "/budget", "/transactions"]) {
    await page.goto(`${DEMO}${path}`);
    await page.getByRole("link", { name: /^Next month/ }).click();
    await expect(page).toHaveURL(/month=/);
    await expectBuiltLinks(page);
    await expect(page.getByText(/Import a statement/)).toHaveCount(0);
  }
  await expect(page.getByText(/^The sample data goes from \w+ \d{4} to \w+ \d{4}\.$/)).toBeVisible();
  await page.getByRole("link", { name: /^Go to \w+ \d{4}$/ }).click();
  await expect(page.getByRole("row", { name: /PINE RIDGE OUTFITTERS/ }).first()).toBeVisible();
  expect(wrong).toEqual([]);
});

test("DEMO-02 a saved budget and an edited row stay from screen to screen, until a reload", async ({ page }) => {
  const wrong = await serveDemo(page);
  await page.goto(DEMO);
  const budgeted = page
    .getByRole("region", { name: "Month summary" })
    .getByText("Budgeted", { exact: true })
    .locator("xpath=following-sibling::*");
  const atFirst = await budgeted.innerText();

  await openScreen(page, "Budget");
  await expectBuiltLinks(page);
  const dining = page.getByRole("row", { name: /Dining/ });
  await fillIn(dining.getByRole("textbox"), "500");
  await page.getByRole("button", { name: "Save Budget" }).click();
  await expect(page.getByText("Budget saved")).toBeVisible();
  await expect(dining.getByRole("textbox")).toHaveValue("500.00");

  await openScreen(page, "Transactions");
  const bistro = page.getByRole("row", { name: /HARBOR LANE BISTRO/ }).first();
  await bistro.getByRole("button", { name: /^Edit/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Category", { exact: true }).selectOption({ label: "Dining" });
  await fillIn(dialog.getByLabel("Label"), "Dinner with friends");
  await expect(dialog.getByLabel("Trip", { exact: true })).toBeEnabled();
  await dialog.getByRole("button", { name: "Save Row" }).click();
  await expect(dialog).toBeHidden();
  const labeled = page.getByRole("row", { name: /Dinner with friends/ });
  await expect(labeled).toContainText("Dining");

  await openScreen(page, "Overview");
  await expect(budgeted).not.toHaveText(atFirst);
  await expect(page.getByText("7 rows need review")).toBeVisible();
  await openScreen(page, "Transactions");
  await expect(labeled).toBeVisible();

  await page.goto(DEMO);
  await expect(budgeted).toHaveText(atFirst);
  await expect(page.getByText("8 rows need review")).toBeVisible();
  expect(wrong).toEqual([]);
});

test("DEMO-02 a row can be split, and the split taken away again", async ({ page }) => {
  const wrong = await serveDemo(page);
  await page.goto(`${DEMO}/transactions`);
  const shop = page.getByRole("row", { name: /PINE RIDGE OUTFITTERS/ }).first();
  await shop.getByRole("button", { name: /^Edit/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Split..." }).click();

  const form = page.getByRole("dialog", { name: "Split Row" });
  await expect(form.getByText("Looking at earlier bills")).toBeHidden();
  await fillIn(form.getByLabel("Amount of part 1"), "10");
  await form.getByLabel("Category of part 1").selectOption({ label: "Shopping" });
  await form.getByRole("button", { name: "Add What's Left" }).click();
  await form.getByLabel("Category of part 2").selectOption({ label: "Entertainment" });
  await form.getByRole("button", { name: "Save Split" }).click();
  await expect(form).toBeHidden();
  const notice = page.getByRole("main").getByRole("status").last();
  await expect(notice).toHaveText(/^The row from .+ was split into 2 parts\.$/);
  await page.getByRole("button", { name: "Show 2 Parts of PINE RIDGE OUTFITTERS" }).click();
  await expect(
    page.getByRole("list", { name: "Parts of PINE RIDGE OUTFITTERS" }).getByRole("listitem"),
  ).toHaveText([/Shopping-\$10\.00$/, /Entertainment-\$\d/]);

  await page.getByRole("button", { name: "Edit Split of PINE RIDGE OUTFITTERS" }).click();
  await page.getByRole("dialog", { name: "Edit Split" }).getByRole("button", { name: "Remove Split..." }).click();
  await page.getByRole("alertdialog", { name: "Remove Split" }).getByRole("button", { name: "Remove Split" }).click();
  await expect(notice).toHaveText(/^The split was removed from the row from .+\. It needs review again\.$/);
  await expect(page.getByRole("button", { name: "Edit Split of PINE RIDGE OUTFITTERS" })).toHaveCount(0);
  expect(wrong).toEqual([]);
});

test("DEMO-02 money paid back and a trip are saved from their dialogs, and a filter keeps the address in the demo", async ({ page }) => {
  const wrong = await serveDemo(page);
  await page.goto(`${DEMO}/transactions`);
  const rowOf = (name: RegExp) => page.getByRole("row", { name }).first();

  await rowOf(/NORTHWIND LABS PAYROLL/).getByRole("button", { name: /^Edit/ }).click();
  const editRow = page.getByRole("dialog", { name: "Edit Row" });
  await editRow.getByLabel("Type", { exact: true }).selectOption({ label: "Reimbursement" });
  await editRow.getByRole("button", { name: "Choose Payment..." }).click();
  const choose = page.getByRole("dialog", { name: "Choose Payment" });
  await choose.getByRole("checkbox").first().check();
  await choose.getByRole("button", { name: "Done" }).click();
  await editRow.getByRole("button", { name: "Save Row" }).click();
  await expect(editRow).toBeHidden();
  await expect(rowOf(/NORTHWIND LABS PAYROLL/)).toContainText("Reimbursement");
  await expect(page.getByText("Paid back", { exact: false }).filter({ visible: true }).first()).toBeVisible();

  await rowOf(/MAPLE STREET MARKET/).getByRole("checkbox").check();
  await page.getByRole("region", { name: "Selection" }).getByRole("button", { name: "Add to Trip..." }).click();
  const trip = page.getByRole("dialog", { name: "Add 1 Row to a Trip" });
  await trip.getByLabel("Trip", { exact: true }).selectOption({ label: "Lake Weekend" });
  await trip.getByRole("button", { name: "Add to Trip" }).click();
  await expect(trip).toBeHidden();

  await page.getByLabel("Type", { exact: true }).selectOption({ label: "Income" });
  await expect(page).toHaveURL(/type=income/);
  expect(new URL(page.url()).pathname).toBe(`${BASE_PATH}/transactions`);
  expect(wrong).toEqual([]);
});

test("DEMO-03 the sample import adds the newest days once, and a group from the inbox lands in the totals", async ({ page }) => {
  const wrong = await serveDemo(page);
  await page.goto(DEMO);
  await openScreen(page, "Import");
  // The files come with the screen, so a visitor's own statement can't get in.
  await expect(page.getByRole("group", { name: "Files to import" }).getByRole("listitem")).toHaveCount(4);
  await expect(page.locator('input[type="file"]')).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Choose Files" })).toHaveCount(0);

  const result = page.getByRole("group", { name: "Import result" });
  const count = (name: string) => result.getByText(name, { exact: true }).locator("xpath=following-sibling::*");
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await expect(count("New")).toHaveText(/^[1-9]\d$/);
  await page.screenshot({ path: "sandbox/.shots/demo-import-result.png" });
  const added = Number(await count("New").innerText());
  const skipped = Number(await count("Skipped").innerText());
  await page.getByRole("button", { name: "Import Again" }).click();
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await expect(count("New")).toHaveText("0");
  await expect(count("Skipped")).toHaveText(String(skipped + added));

  await openScreen(page, "Overview");
  const before = await spent(page).innerText();
  await page.getByRole("link", { name: /rows need review/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Review Inbox" })).toBeVisible();
  await expectBuiltLinks(page);
  const merchants = page.getByRole("region", { name: "Merchants" });
  // The largest group is open from the start.
  await expect(merchants.getByRole("button", { name: /^HARBOR LANE BISTRO/ })).toHaveAttribute("aria-expanded", "true");
  await merchants.getByLabel("Category").selectOption({ label: "Dining" });
  await page.screenshot({ path: "sandbox/.shots/demo-review-inbox.png" });
  await page.getByRole("button", { name: "Accept 5 Rows" }).click();
  await expect(merchants.getByRole("button", { name: /^HARBOR LANE BISTRO/ })).toHaveCount(0);
  await openScreen(page, "Overview");
  await expect(spent(page)).not.toHaveText(before);
  await openScreen(page, "Budget");
  const dining = page.getByRole("region", { name: "Budget by category" }).getByRole("button", { name: /Dining/ }).filter({ visible: true });
  await dining.click();
  await expect(page.getByText("HARBOR LANE BISTRO").filter({ visible: true })).toHaveCount(5);
  expect(wrong).toEqual([]);
});

test("DEMO-03 each tab of the inbox has something to decide, and deciding it takes it off the list", async ({ page }) => {
  const wrong = await serveDemo(page);
  await page.goto(`${DEMO}/review`);
  const tab = (name: string) =>
    page.getByRole("navigation", { name: "Review sections" }).getByRole("link", { name: new RegExp(`^${name}`) });
  mkdirSync("sandbox/.shots", { recursive: true });

  await tab("No Merchant").click();
  await expect(tab("No Merchant")).toHaveText(/1$/);
  await expect(page.getByText("[REDACTED]").filter({ visible: true }).first()).toBeVisible();

  await tab("Possible Transfers").click();
  await expect(tab("Possible Transfers")).toHaveText(/1$/);
  await page.screenshot({ path: "sandbox/.shots/demo-review-transfers.png" });
  await page.getByRole("button", { name: "Mark as Transfer" }).click();
  await expect(tab("Possible Transfers")).toHaveText(/0$/);

  await tab("Possible Duplicates").click();
  await expect(tab("Possible Duplicates")).toHaveText(/1$/);
  await page.getByRole("button", { name: /^Dismiss BLUE DOOR COFFEE/ }).filter({ visible: true }).click();
  await expect(tab("Possible Duplicates")).toHaveText(/0$/);

  await tab("Reimbursements").click();
  await expect(tab("Reimbursements")).toHaveText(/1$/);
  await expect(page.getByText("ZELLE PAYMENT FROM ALEX MORGAN").filter({ visible: true }).first()).toBeVisible();
  await page.screenshot({ path: "sandbox/.shots/demo-review-reimbursements.png" });
  await page.getByRole("button", { name: /^Choose Payment for/ }).filter({ visible: true }).click();
  await expect(page.getByRole("dialog").getByRole("checkbox").first()).toBeVisible();
  expect(wrong).toEqual([]);
});

test("DEMO-03 a change that fails shows the demo's own notice, and blames no server", async ({ page }) => {
  await serveDemo(page);
  await page.goto(`${DEMO}/review?section=transfers`);
  await expect(page.getByRole("button", { name: "Mark as Transfer" })).toBeVisible();
  // A new pair needs an ID, so this breaks that change alone.
  await page.evaluate(() => {
    crypto.randomUUID = () => {
      throw new Error("Broken on purpose.");
    };
  });
  await page.getByRole("button", { name: "Mark as Transfer" }).click();
  await expect(page.getByText("The demo stopped working. Reload the page to start it again.")).toBeVisible();
  await expect(page.getByText(/server/)).toHaveCount(0);
});

test("DEMO-03 a tab of the inbox outlives a reload, and a rule the inbox offers is saved and undone", async ({ page }) => {
  const wrong = await serveDemo(page);
  await page.goto(`${DEMO}/review`);
  const transfers = page.getByRole("navigation", { name: "Review sections" }).getByRole("link", { name: /^Possible Transfers/ });
  await transfers.click();
  await expect(page).toHaveURL(`${DEMO}/review?section=transfers`);
  await page.reload();
  await expect(transfers).toHaveAttribute("aria-current", "page");

  await page.getByRole("link", { name: /^Merchants/ }).click();
  const merchants = page.getByRole("region", { name: "Merchants" });
  await expect(merchants.getByRole("button", { name: /^HARBOR LANE BISTRO/ })).toHaveAttribute("aria-expanded", "true");
  await merchants.getByLabel("Type", { exact: true }).selectOption({ label: "Personal" });
  await page.getByRole("button", { name: /^Accept \d+ Rows?$/ }).click();

  // A type is something past categories can't give, so a rule is offered for it.
  await page.getByRole("button", { name: "Add Rule..." }).click();
  const dialog = page.getByRole("dialog", { name: "Add Rule" });
  await expect(dialog.getByLabel("Value")).toHaveValue("HARBOR LANE BISTRO");
  await dialog.getByRole("button", { name: "Save Rule" }).click();
  const notice = page.getByRole("main").getByRole("status");
  await expect(notice).toHaveText(/^Rule saved\. It applies to future imports\./);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(notice).toHaveText("The rule was deleted.");
  expect(wrong).toEqual([]);
});

for (const width of WIDTHS) {
  test(`DEMO-03 Import and the Review Inbox open by their addresses, and fit on ${width.name}`, async ({ page }) => {
    await page.setViewportSize(width.viewport);
    const wrong = await serveDemo(page);
    for (const [path, name] of [["import", "Import"], ["review?section=transfers", "Review Inbox"], ["review", "Review Inbox"]]) {
      await page.goto(`${DEMO}/${path}`);
      await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
      await expectNoSidewaysScroll(page);
      await page.screenshot({ path: join("sandbox/.shots", `${shotName(`demo-${path.split("?")[0]}`, width)}.png`) });
    }
    expect(wrong).toEqual([]);
  });
}
