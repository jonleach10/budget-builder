import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { fetchedAhead } from "../fetchedAhead.ts";
import { letReplySettle } from "./heldSaves.ts";
import { shotName, WIDTHS } from "./widths.ts";

/**
 * ACC-31 to ACC-37: two choices on the Account page, the second made before the
 * first one's page arrives. The first page is held in the browser, and let go
 * once the second is open, so its late arrival is checked too.
 */

const CARD = "Sandbox Card · Ending 2222";
const GIROKONTO = "Sandbox Girokonto · Ending 3333";
const NO_ROWS = "Sandbox Commerzbank Savings · Ending 5555";

/** The month this many months from now, such as "2026-10", in UTC as the app reads it. */
function monthKey(offset: number): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1))
    .toISOString()
    .slice(0, 7);
}

/** Waits for the page to go quiet, because a choice made before React attaches is lost. */
async function openAccounts(page: Page): Promise<void> {
  await page.goto("/accounts", { waitUntil: "networkidle" });
}

const picker = (page: Page): Locator => page.getByRole("combobox", { name: "Account" });

/** Each width has its own selects, and the other width's are hidden. */
const monthSelect = (page: Page, name: "From" | "To"): Locator =>
  page.getByRole("combobox", { name, exact: true });

const shortcut = (page: Page, name: string): Locator =>
  page.getByRole("navigation", { name: "Period" }).getByRole("link", { name, exact: true });

async function accountId(page: Page, label: string): Promise<string> {
  const id = await picker(page).locator("option", { hasText: label }).getAttribute("value");
  expect(id, label).not.toBeNull();
  return id ?? "";
}

type Address = { account: string } & (
  | { from: string; to: string }
  /** All Months, which the address names instead of its dates. */
  | { period: "all" }
);

function isAt(url: URL, address: Address): boolean {
  const asked = url.searchParams;
  return (
    url.pathname === "/accounts" &&
    Object.entries(address).every(([name, value]) => asked.get(name) === value)
  );
}

/**
 * Holds every request for the page at this address, fetched ahead or not, until
 * it's let go, or failed as a lost connection would. The browser can still open
 * a failed address itself, which is what Next does when it can't fetch a page.
 */
async function holdPage(page: Page, address: Address) {
  let release: (how: "letGo" | "fail") => void = () => {};
  const released = new Promise<"letGo" | "fail">((done) => {
    release = done;
  });
  await page.route(
    (url) => isAt(url, address),
    async (route) => {
      const fails = (await released) === "fail" && !route.request().isNavigationRequest();
      // A request the page has given up on can't be continued.
      await (fails ? route.abort() : route.continue()).catch(() => undefined);
    },
  );
  return {
    asked: page.waitForRequest((request) => isAt(new URL(request.url()), address)),
    letGo: () => release("letGo"),
    fail: () => release("fail"),
  };
}

/** The address, the controls, and every figure on the page. */
async function everything(page: Page) {
  return {
    address: page.url(),
    account: await picker(page).inputValue(),
    from: await monthSelect(page, "From").inputValue(),
    to: await monthSelect(page, "To").inputValue(),
    // The app's frame is a main too, around the page's own.
    page: await page.getByRole("main").last().innerText(),
  };
}

/** The page shows just what its address shows when it's opened on its own. */
async function expectAsOpenedAlone(page: Page): Promise<void> {
  const shown = await everything(page);
  await page.goto(page.url());
  await expect.poll(() => everything(page)).toEqual(shown);
}

/** Only on request, for a PR's Proof: these states show only while a page loads. */
async function picture(page: Page, name: string): Promise<void> {
  const folder = process.env.SANDBOX_SHOT_DIR;
  if (!folder) return;
  mkdirSync(folder, { recursive: true });
  // Next's dev badge floats over the page, and it isn't part of the app.
  await page.addStyleTag({ content: "nextjs-portal { display: none; }" });
  await page.screenshot({ path: join(folder, `${name}.png`), animations: "disabled" });
}

/** Rename Account names the account it would rename. */
async function expectRenames(page: Page, name: string): Promise<void> {
  await page.getByRole("button", { name: "Rename Account" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Name", { exact: true })).toHaveValue(name);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
}

/** Opens Rename Account, which has to name the first account, and saves the second name. */
async function rename(page: Page, from: string, to: string): Promise<void> {
  await page.getByRole("button", { name: "Rename Account" }).click();
  const dialog = page.getByRole("dialog");
  const name = dialog.getByLabel("Name", { exact: true });
  await expect(name).toHaveValue(from);
  await name.fill(to);
  await dialog.getByRole("button", { name: "Save" }).click();
}

const option = (page: Page, account: string): Locator =>
  picker(page).locator(`option[value="${account}"]`);

/** Next fetches pages ahead only in production mode. */
const FETCHES_AHEAD = process.env.SANDBOX_MODE === "production";

// A phone has no Command key, so this one runs at desktop width alone. On Linux,
// as on GitHub's machines, the key that opens a new tab is Control.
test("ACC-34: Command-click on a shortcut opens a new tab for the account just chosen", async ({
  page,
}) => {
  await openAccounts(page);
  const girokonto = await accountId(page, GIROKONTO);
  const lastThree = { account: girokonto, from: monthKey(-3), to: monthKey(-1) };
  const first = await holdPage(page, lastThree);
  await picker(page).selectOption({ label: GIROKONTO });
  await first.asked;
  const before = await everything(page);

  const opened = page.context().waitForEvent("page");
  await shortcut(page, "This Month").click({ modifiers: ["ControlOrMeta"] });
  const tab = await opened;
  await expect(tab).toHaveURL((url) =>
    isAt(url, { account: girokonto, from: monthKey(0), to: monthKey(0) }),
  );
  await expect(tab.getByText(/^Amounts are in EUR, /)).toBeVisible();
  await expect(picker(tab)).toHaveValue(girokonto);
  await expect(shortcut(tab, "This Month")).toHaveAttribute("aria-current", "page");

  // This tab still waits for the account, for the months it had.
  expect(await everything(page)).toEqual(before);
  first.letGo();
  await expect(page).toHaveURL((url) => isAt(url, lastThree));
  await expectAsOpenedAlone(page);
});

for (const width of WIDTHS) {
  test.describe(`at ${width.name} width`, () => {
    test.use({ viewport: width.viewport });

    test("ACC-31: an account, then a shortcut, opens that account for that period", async ({
      page,
    }) => {
      await openAccounts(page);
      const girokonto = await accountId(page, GIROKONTO);
      const first = await holdPage(page, {
        account: girokonto,
        from: monthKey(-3),
        to: monthKey(-1),
      });

      await picker(page).selectOption({ label: GIROKONTO });
      await first.asked;
      // The card's figures still show, so it's the card that would be renamed.
      await expect(page.getByText(/^Amounts are in USD, /)).toBeVisible();
      await expect(picker(page)).toHaveValue(girokonto);
      await expectRenames(page, "Sandbox Card");

      await shortcut(page, "This Month").click();
      await expect(page).toHaveURL((url) =>
        isAt(url, { account: girokonto, from: monthKey(0), to: monthKey(0) }),
      );
      await expect(page.getByText(/^Amounts are in EUR, /)).toBeVisible();
      await expect(shortcut(page, "This Month")).toHaveAttribute("aria-current", "page");
      await expect(picker(page)).toHaveValue(girokonto);
      await expect(monthSelect(page, "From")).toHaveValue(monthKey(0));
      await expect(monthSelect(page, "To")).toHaveValue(monthKey(0));
      await expectRenames(page, "Sandbox Girokonto");
      await picture(page, shotName("acc-31-account-then-period", width));

      // The page chosen first arrives late, and changes nothing.
      const before = await everything(page);
      first.letGo();
      await letReplySettle(page);
      expect(await everything(page)).toEqual(before);
      await expectAsOpenedAlone(page);
    });

    test("ACC-31: a period, then an account, opens that account for that period", async ({
      page,
    }) => {
      await openAccounts(page);
      const card = await accountId(page, CARD);
      const girokonto = await accountId(page, GIROKONTO);
      const first = await holdPage(page, { account: card, from: monthKey(0), to: monthKey(0) });

      await shortcut(page, "This Month").click();
      await first.asked;
      await picker(page).selectOption({ label: GIROKONTO });

      await expect(page).toHaveURL((url) =>
        isAt(url, { account: girokonto, from: monthKey(0), to: monthKey(0) }),
      );
      await expect(page.getByText(/^Amounts are in EUR, /)).toBeVisible();
      first.letGo();
      await letReplySettle(page);
      await expectAsOpenedAlone(page);
    });

    test("ACC-31: a choice made before the page's code loads is undone, never shown over other figures", async ({
      page,
    }) => {
      let letGo: () => void = () => {};
      const released = new Promise<void>((done) => {
        letGo = done;
      });
      await page.route("**/_next/static/**/*.js*", async (route) => {
        await released;
        await route.continue().catch(() => undefined);
      });
      await page.goto("/accounts", { waitUntil: "commit" });
      const card = await accountId(page, CARD);
      await picker(page).selectOption({ label: GIROKONTO });
      await monthSelect(page, "From").selectOption(monthKey(-2));
      letGo();

      await expect(picker(page)).toHaveValue(card);
      await expect(monthSelect(page, "From")).toHaveValue(monthKey(-3));
      await expect(page.getByText(/^Amounts are in USD, /)).toBeVisible();

      // Now that the code is here, the same choice opens its page.
      await picker(page).selectOption({ label: GIROKONTO });
      await expect(page.getByText(/^Amounts are in EUR, /)).toBeVisible();
      await expectAsOpenedAlone(page);
    });

    test("ACC-32: From, then To, opens the range the two selects show", async ({ page }) => {
      await openAccounts(page);
      const card = await accountId(page, CARD);
      const first = await holdPage(page, {
        account: card,
        from: monthKey(-4),
        to: monthKey(-1),
      });

      await monthSelect(page, "From").selectOption(monthKey(-4));
      await first.asked;
      await monthSelect(page, "To").selectOption(monthKey(-2));
      await expect(monthSelect(page, "From")).toHaveValue(monthKey(-4));
      await expect(monthSelect(page, "To")).toHaveValue(monthKey(-2));

      await expect(page).toHaveURL((url) =>
        isAt(url, { account: card, from: monthKey(-4), to: monthKey(-2) }),
      );
      await expect(monthSelect(page, "From")).toHaveValue(monthKey(-4));
      await expect(monthSelect(page, "To")).toHaveValue(monthKey(-2));
      await picture(page, shotName("acc-32-from-then-to", width));

      first.letGo();
      await letReplySettle(page);
      await expectAsOpenedAlone(page);
    });

    test("ACC-32: a From later than To moves To at once, and the next choice starts there", async ({
      page,
    }) => {
      await openAccounts(page);
      const card = await accountId(page, CARD);
      const first = await holdPage(page, { account: card, from: monthKey(0), to: monthKey(0) });

      await monthSelect(page, "From").selectOption(monthKey(0));
      await first.asked;
      await expect(monthSelect(page, "To")).toHaveValue(monthKey(0));
      await monthSelect(page, "From").selectOption(monthKey(-2));

      // As the same two choices do when each page arrives first.
      await expect(page).toHaveURL((url) =>
        isAt(url, { account: card, from: monthKey(-2), to: monthKey(0) }),
      );
      first.letGo();
      await letReplySettle(page);
      await expectAsOpenedAlone(page);
    });

    test("ACC-33: Back before a chosen page arrives, then Forward, show the page they open", async ({
      page,
    }) => {
      await openAccounts(page);
      const card = await accountId(page, CARD);
      const girokonto = await accountId(page, GIROKONTO);
      await shortcut(page, "This Month").click();
      await expect(shortcut(page, "This Month")).toHaveAttribute("aria-current", "page");

      const chosen = await holdPage(page, {
        account: girokonto,
        from: monthKey(0),
        to: monthKey(0),
      });
      await picker(page).selectOption({ label: GIROKONTO });
      await chosen.asked;
      await page.goBack();

      await expect(page).toHaveURL(/\/accounts$/);
      await expect(shortcut(page, "Last 3 Months")).toHaveAttribute("aria-current", "page");
      await expect(picker(page)).toHaveValue(card);
      await expect(monthSelect(page, "From")).toHaveValue(monthKey(-3));
      await expect(monthSelect(page, "To")).toHaveValue(monthKey(-1));

      chosen.letGo();
      await letReplySettle(page);
      await expect(page).toHaveURL(/\/accounts$/);
      await expect(picker(page)).toHaveValue(card);

      await page.goForward();
      await expect(page).toHaveURL((url) =>
        isAt(url, { account: card, from: monthKey(0), to: monthKey(0) }),
      );
      await expect(shortcut(page, "This Month")).toHaveAttribute("aria-current", "page");
      await expect(picker(page)).toHaveValue(card);
      await expect(monthSelect(page, "From")).toHaveValue(monthKey(0));
      await expectAsOpenedAlone(page);
    });

    test("ACC-33: Back and Forward after two quick choices skip the page that never opened", async ({
      page,
    }) => {
      await openAccounts(page);
      const card = await accountId(page, CARD);
      const girokonto = await accountId(page, GIROKONTO);
      const first = await holdPage(page, {
        account: girokonto,
        from: monthKey(-3),
        to: monthKey(-1),
      });
      await picker(page).selectOption({ label: GIROKONTO });
      await first.asked;
      await shortcut(page, "This Month").click();
      await expect(page.getByText(/^Amounts are in EUR, /)).toBeVisible();
      first.letGo();

      await page.goBack();
      await expect(page).toHaveURL(/\/accounts$/);
      await expect(page.getByText(/^Amounts are in USD, /)).toBeVisible();
      await expect(picker(page)).toHaveValue(card);
      await expect(monthSelect(page, "From")).toHaveValue(monthKey(-3));

      await page.goForward();
      await expect(page.getByText(/^Amounts are in EUR, /)).toBeVisible();
      await expect(picker(page)).toHaveValue(girokonto);
      await expect(monthSelect(page, "From")).toHaveValue(monthKey(0));
      await expect(monthSelect(page, "To")).toHaveValue(monthKey(0));
    });

    test("ACC-34: a shortcut keeps the scroll position, and opens the page fetched ahead", async ({
      page,
    }) => {
      await openAccounts(page);
      const card = await accountId(page, CARD);
      await page.evaluate(() => window.scrollTo(0, 150));
      const scrolled = () => page.evaluate(() => window.scrollY);
      expect(await scrolled()).toBe(150);

      const hover = () => shortcut(page, "Last 12 Months").hover();
      if (FETCHES_AHEAD) await fetchedAhead(page, "/accounts", hover);
      else await hover();

      const asked: string[] = [];
      page.on("request", (request) => {
        if (new URL(request.url()).pathname === "/accounts") asked.push(request.url());
      });
      await shortcut(page, "Last 12 Months").click();
      await expect(page).toHaveURL((url) =>
        isAt(url, { account: card, from: monthKey(-12), to: monthKey(-1) }),
      );
      await expect(shortcut(page, "Last 12 Months")).toHaveAttribute("aria-current", "page");
      expect(await scrolled()).toBe(150);
      // The page was already here, so the click asked the server for nothing.
      if (FETCHES_AHEAD) expect(asked).toEqual([]);
    });

    test("ACC-35: a quick choice whose page fails to load still settles on that choice", async ({
      page,
    }) => {
      await openAccounts(page);
      const girokonto = await accountId(page, GIROKONTO);
      const lastThree = { account: girokonto, from: monthKey(-3), to: monthKey(-1) };
      const thisMonth = { account: girokonto, from: monthKey(0), to: monthKey(0) };
      const first = await holdPage(page, lastThree);
      const second = await holdPage(page, thisMonth);

      await picker(page).selectOption({ label: GIROKONTO });
      await first.asked;
      await shortcut(page, "This Month").click();
      await second.asked;
      // The first page's reply comes and goes unused. With it still on its way, Next
      // can go back to that first choice instead, or show nothing, as on any screen.
      const unused = page.waitForResponse((response) => isAt(new URL(response.url()), lastThree));
      first.letGo();
      await (await unused).finished();
      const failed = page.waitForEvent("requestfailed", (request) =>
        isAt(new URL(request.url()), thisMonth),
      );
      second.fail();
      await failed;

      await expect(page).toHaveURL((url) => isAt(url, thisMonth));
      await expect(page.getByText(/^Amounts are in EUR, /)).toBeVisible();
      await expect(picker(page)).toHaveValue(girokonto);
      await letReplySettle(page);
      await expectAsOpenedAlone(page);
    });

    test("ACC-35: one choice whose page fails to load settles on that choice", async ({ page }) => {
      await openAccounts(page);
      const girokonto = await accountId(page, GIROKONTO);
      const lastThree = { account: girokonto, from: monthKey(-3), to: monthKey(-1) };
      const chosen = await holdPage(page, lastThree);
      await picker(page).selectOption({ label: GIROKONTO });
      await chosen.asked;
      const failed = page.waitForEvent("requestfailed", (request) =>
        isAt(new URL(request.url()), lastThree),
      );
      chosen.fail();
      await failed;

      await expect(page).toHaveURL((url) => isAt(url, lastThree));
      await expect(page.getByText(/^Amounts are in EUR, /)).toBeVisible();
      await letReplySettle(page);
      await expectAsOpenedAlone(page);
    });

    test("ACC-37: a rename saved while another account's page loads renames the account it named", async ({
      page,
    }) => {
      await openAccounts(page);
      const card = await accountId(page, CARD);
      const girokonto = await accountId(page, GIROKONTO);
      const chosen = await holdPage(page, {
        account: girokonto,
        from: monthKey(-3),
        to: monthKey(-1),
      });
      await picker(page).selectOption({ label: GIROKONTO });
      await chosen.asked;
      await rename(page, "Sandbox Card", "Sandbox Card Renamed");
      chosen.letGo();

      await expect(page.getByRole("dialog")).toBeHidden();
      await expect(page).toHaveURL((url) =>
        isAt(url, { account: girokonto, from: monthKey(-3), to: monthKey(-1) }),
      );
      await expect(page.getByText(/^Amounts are in EUR, /)).toBeVisible();
      await expect(option(page, card)).toHaveText("Sandbox Card Renamed · Ending 2222");
      await expect(option(page, girokonto)).toHaveText(GIROKONTO);
      await letReplySettle(page);
      await expectAsOpenedAlone(page);

      // Puts the name back, for the flows after this one.
      await picker(page).selectOption(card);
      await expect(page.getByText(/^Amounts are in USD, /)).toBeVisible();
      await rename(page, "Sandbox Card Renamed", "Sandbox Card");
      await expect(page.getByRole("dialog")).toBeHidden();
      await expect(option(page, card)).toHaveText(CARD);
    });

    for (const field of ["From", "To"] as const) {
      test(`ACC-36: All Months, then an account, then ${field}, opens the range the selects show`, async ({
        page,
      }) => {
        await openAccounts(page);
        const girokonto = await accountId(page, GIROKONTO);
        await shortcut(page, "All Months").click();
        await expect(shortcut(page, "All Months")).toHaveAttribute("aria-current", "page");
        const all = {
          from: await monthSelect(page, "From").inputValue(),
          to: await monthSelect(page, "To").inputValue(),
        };
        const first = await holdPage(page, { account: girokonto, period: "all" });
        await picker(page).selectOption({ label: GIROKONTO });
        await first.asked;
        await monthSelect(page, field).selectOption(monthKey(-2));

        const range = field === "From" ? { ...all, from: monthKey(-2) } : { ...all, to: monthKey(-2) };
        await expect(monthSelect(page, "From")).toHaveValue(range.from);
        await expect(monthSelect(page, "To")).toHaveValue(range.to);
        await expect(page).toHaveURL((url) => isAt(url, { account: girokonto, ...range }));
        await expect(page.getByText(/^Amounts are in EUR, /)).toBeVisible();
        first.letGo();
        await letReplySettle(page);
        await expectAsOpenedAlone(page);
      });
    }

    test("ACC-36: after All Months, a quick range on another account uses the first one's months", async ({
      page,
    }) => {
      await openAccounts(page);
      const card = await accountId(page, CARD);
      const noRows = await accountId(page, NO_ROWS);
      await shortcut(page, "All Months").click();
      await expect(shortcut(page, "All Months")).toHaveAttribute("aria-current", "page");
      const lastMonth = await monthSelect(page, "To").inputValue();

      // This account has no months of its own, so the To can only be Sandbox Card's.
      const first = await holdPage(page, { account: noRows, period: "all" });
      await picker(page).selectOption({ label: NO_ROWS });
      await first.asked;
      await monthSelect(page, "From").selectOption(monthKey(-2));
      const range = { from: monthKey(-2), to: lastMonth };
      await expect(page).toHaveURL((url) => isAt(url, { account: noRows, ...range }));
      await expect(
        page.getByRole("heading", { name: "No rows in Sandbox Commerzbank Savings" }),
      ).toBeVisible();
      await expect(picker(page)).toHaveValue(noRows);
      first.letGo();
      await letReplySettle(page);

      // The range stays chosen for the next account.
      await picker(page).selectOption({ label: CARD });
      await expect(page).toHaveURL((url) => isAt(url, { account: card, ...range }));
      await expectAsOpenedAlone(page);
    });
  });
}
