import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Locator, type Page } from "./test.ts";
import { holdPageAt } from "./heldPages.ts";
import { letReplySettle } from "./heldSaves.ts";
import { shotName, WIDTHS } from "./widths.ts";

/**
 * NAV-04: a page request is lost, with one page change on its way or two. Before
 * `lib/lastPageChange.ts`, the app could go back to the first one, or show an
 * empty page. Every screen changes page through the same router, so two do here:
 * Accounts, with a select and a link, and Budget, with links alone.
 */

/** Next fetches pages ahead only in production mode. */
const FETCHES_AHEAD = process.env.SANDBOX_MODE === "production";

const GIROKONTO = "Sandbox Girokonto · Ending 3333";

/** The month this many months from now, such as "2026-10", in UTC as the app reads it. */
function monthKey(offset: number): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1))
    .toISOString()
    .slice(0, 7);
}

type Address = Record<string, string>;

type Screen = {
  name: string;
  path: string;
  start: string;
  /** The addresses the two choices open. */
  addresses: (page: Page) => Promise<{ first: Address; second: Address }>;
  chooseFirst: (page: Page) => Promise<unknown>;
  /** The link that makes the second choice, and what its address always names. */
  link: (page: Page) => Locator;
  linkAddress: Address;
  /** The page the link opens shows, whatever was chosen before it. */
  expectLink: (page: Page) => Promise<void>;
  /** The screen's own controls and figures show the second choice. */
  expectSecond: (page: Page) => Promise<void>;
};

const picker = (page: Page) => page.getByRole("combobox", { name: "Account" });

const thisMonth = (page: Page) =>
  page
    .getByRole("navigation", { name: "Period" })
    .getByRole("link", { name: "This Month", exact: true });

const monthName = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

/** Budget's month, beside its arrows. */
async function expectLastMonth(page: Page): Promise<void> {
  const shown = page.getByText(monthName(monthKey(-1)), { exact: true });
  await expect(shown.filter({ visible: true }).first()).toBeVisible();
}

const SCREENS: readonly Screen[] = [
  {
    name: "Accounts",
    path: "/accounts",
    start: "/accounts",
    async addresses(page) {
      const option = picker(page).locator("option", { hasText: GIROKONTO });
      const account = (await option.getAttribute("value")) ?? "";
      expect(account).not.toBe("");
      return {
        first: { account, from: monthKey(-3), to: monthKey(-1) },
        second: { account, from: monthKey(0), to: monthKey(0) },
      };
    },
    chooseFirst: (page) => picker(page).selectOption({ label: GIROKONTO }),
    link: thisMonth,
    linkAddress: { from: monthKey(0), to: monthKey(0) },
    expectLink: (page) => expect(thisMonth(page)).toHaveAttribute("aria-current", "page"),
    async expectSecond(page) {
      await expect(page.getByText(/^Amounts are in EUR, /)).toBeVisible();
      await expect(thisMonth(page)).toHaveAttribute("aria-current", "page");
    },
  },
  {
    name: "Budget",
    path: "/budget",
    start: `/budget?month=${monthKey(-2)}&view=us`,
    addresses: async () => ({
      first: { month: monthKey(-3), view: "us" },
      second: { month: monthKey(-1), view: "us" },
    }),
    chooseFirst: (page) => page.getByRole("link", { name: "Previous month" }).click(),
    link: (page) => page.getByRole("link", { name: "Next month" }),
    linkAddress: { month: monthKey(-1), view: "us" },
    expectLink: expectLastMonth,
    expectSecond: expectLastMonth,
  },
];

/** Whether the URL is this screen, with everything the address names. */
const isAt = (screen: Screen, address: Address) => (url: URL) =>
  url.pathname === screen.path &&
  Object.entries(address).every(([name, value]) => url.searchParams.get(name) === value);

/** The page shows just what its address shows when it's opened on its own. */
async function expectAsOpenedAlone(page: Page): Promise<void> {
  // The app's frame is a main too, around the page's own.
  const everything = async () => [page.url(), await page.getByRole("main").last().innerText()];
  const shown = await everything();
  await page.goto(page.url());
  await expect.poll(everything).toEqual(shown);
}

/** Only on request, for a PR's Proof: sandbox:shot can't lose a request. */
async function picture(page: Page, name: string): Promise<void> {
  const folder = process.env.SANDBOX_SHOT_DIR;
  if (!folder) return;
  mkdirSync(folder, { recursive: true });
  // Next's dev badge floats over the page, and it isn't part of the app.
  await page.addStyleTag({ content: "nextjs-portal { display: none; }" });
  await page.screenshot({ path: join(folder, `${name}.png`), animations: "disabled" });
}

for (const width of WIDTHS) {
  for (const screen of SCREENS) {
    test.describe(`NAV-04 on ${screen.name}, at ${width.name} width`, () => {
      test.use({ viewport: width.viewport });

      /** Opens the screen, and makes both choices before either page arrives. */
      async function chooseTwice(page: Page) {
        // Waits for the page to go quiet, because a choice made before React attaches is lost.
        await page.goto(screen.start, { waitUntil: "networkidle" });
        const { first, second } = await screen.addresses(page);
        const pages = {
          first: await holdPageAt(page, isAt(screen, first)),
          second: await holdPageAt(page, isAt(screen, second)),
        };
        await screen.chooseFirst(page);
        await pages.first.asked;
        await screen.link(page).click();
        await pages.second.asked;
        return { ...pages, isAtSecond: isAt(screen, second) };
      }

      test("losing the second page's request still ends on the second page", async ({ page }) => {
        const { first, second, isAtSecond } = await chooseTwice(page);
        await second.lose();

        await expect(page).toHaveURL(isAtSecond);
        await screen.expectSecond(page);
        // The first page's reply is still to come, and changes nothing.
        first.letGo();
        await letReplySettle(page);
        await expect(page).toHaveURL(isAtSecond);
        await screen.expectSecond(page);
        await picture(page, shotName(`nav-04-${screen.name.toLowerCase()}`, width));
        await expectAsOpenedAlone(page);
      });

      test("losing the first page's request doesn't undo the second", async ({ page }) => {
        const { first, second, isAtSecond } = await chooseTwice(page);
        await first.lose();
        await letReplySettle(page);
        second.letGo();

        await expect(page).toHaveURL(isAtSecond);
        await screen.expectSecond(page);
        await letReplySettle(page);
        await expect(page).toHaveURL(isAtSecond);
        await expectAsOpenedAlone(page);
      });

      test("losing a page that was still being fetched ahead when it was clicked isn't an empty page", async ({
        page,
      }) => {
        await page.goto(screen.start, { waitUntil: "networkidle" });
        const isAtLink = isAt(screen, screen.linkAddress);
        const chosen = await holdPageAt(page, isAtLink);
        await screen.link(page).hover();
        // The click finds the hover's fetch on its way, and asks for nothing itself.
        if (FETCHES_AHEAD) await chosen.asked;
        await screen.link(page).click();
        await chosen.asked;
        await chosen.lose();

        await expect(page).toHaveURL(isAtLink);
        await screen.expectLink(page);
        await letReplySettle(page);
        await expectAsOpenedAlone(page);
      });
    });
  }
}
