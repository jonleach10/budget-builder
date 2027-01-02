import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { accountId, addRows, monthsAgo, sql, takeRowsOut, USER } from "./ownerRows.ts";
import { expect, test, type Locator, type Page } from "./test.ts";
import { brokenWords, expectFillsWidth } from "./widths.ts";

/** TRP-01, RUL-07, SET-10 and REC-01: where a card has little room, no text covers another or runs out of it. */

const TRIP = "Sample Coast Trip";
const id = (last: string) => `00000000-0000-4000-8000-00000000f0${last}`;
const [LONG_HAUL, TODAYS_ROW] = [id("96"), id("97")];
const RENTS = ["98", "99", "9a", "9b"].map(id);

/**
 * Window widths to check a card at. The sidebar takes 256 pixels from 768 up, so a card has
 * its least room just there and on the narrowest phone.
 */
const NARROW_WINDOWS = [320, 360, 390, 744, 767, 768, 800, 850, 900, 1000, 1056, 1104, 1280] as const;

/** Every two texts in the section that lie over each other, and every text past its edge. */
const crowded = (section: Locator): Promise<string[]> =>
  section.evaluate((card) => {
    // Lines of text overlap by a pixel or two when nothing is wrong.
    const MOST = 3;
    const scrolls = (from: Element): boolean => {
      for (let box: Element | null = from; box !== null && box !== card; box = box.parentElement) {
        if (["auto", "scroll"].includes(getComputedStyle(box).overflowX)) return true;
      }
      return false;
    };

    const texts: { says: string; lines: DOMRect[] }[] = [];
    const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const { parentElement: holder, textContent } = walker.currentNode;
      const says = (textContent ?? "").trim();
      if (says === "" || holder === null || !holder.checkVisibility() || holder.closest(".sr-only") || scrolls(holder)) continue;
      const range = document.createRange();
      range.selectNodeContents(walker.currentNode);
      texts.push({ says, lines: [...range.getClientRects()] });
    }

    const edge = card.getBoundingClientRect().right;
    const past = texts
      .filter(({ lines }) => lines.some((line) => line.right > edge + 1))
      .map(({ says }) => `"${says}" runs out`);
    const over = (one: DOMRect, other: DOMRect) =>
      Math.min(one.right, other.right) - Math.max(one.left, other.left) > MOST &&
      Math.min(one.bottom, other.bottom) - Math.max(one.top, other.top) > MOST;
    const together = texts.flatMap((one, index) =>
      texts
        .slice(index + 1)
        .filter((other) => one.lines.some((line) => other.lines.some((next) => over(line, next))))
        .map((other) => `"${one.says}" and "${other.says}"`),
    );
    return [...past, ...together];
  });

/** At every width, no text in the section covers another, runs past its edge or breaks a word. */
async function expectTextsApart(page: Page, section: Locator): Promise<void> {
  for (const width of NARROW_WINDOWS) {
    await page.setViewportSize({ width, height: 800 });
    expect.soft(await crowded(section), `at ${width}`).toEqual([]);
    expect.soft(await brokenWords(section), `at ${width}`).toEqual([]);
  }
}

/** Only on request, for a PR's Proof. */
async function picture(page: Page, section: Locator, name: string): Promise<void> {
  const folder = process.env.SANDBOX_SHOT_DIR;
  if (!folder) return;
  mkdirSync(folder, { recursive: true });
  await page.setViewportSize({ width: 768, height: 800 });
  // Next's dev badge floats over the page, and it isn't part of the app.
  await page.addStyleTag({ content: "nextjs-portal { display: none; }" });
  await section.screenshot({ path: join(folder, `${name}.png`), animations: "disabled" });
}

/** The seed has no trips and no entered balances, so all of them are this file's. */
function takeOut(): void {
  takeRowsOut([LONG_HAUL, TODAYS_ROW, ...RENTS]);
  sql(`delete from public.trips where user_id = ${USER}`);
  sql(`delete from public.savings_balances where user_id = ${USER}`);
}

test.beforeEach(takeOut);
test.afterEach(takeOut);

test("TRP-01 a trip's total over $10,000 and its plan stay apart at every window width", async ({ page }) => {
  const trip = `(select id from public.trips where user_id = ${USER} and name = '${TRIP}')`;
  sql(`insert into public.trips (user_id, name) values (${USER}, '${TRIP}')`);
  sql(`insert into public.trip_categories (user_id, trip_id, name, position, planned_minor)
    values (${USER}, ${trip}, 'Flights', 0, 1080000)`);
  addRows([
    { id: LONG_HAUL, lastFour: "2222", postedOn: `${monthsAgo(48)}-15`, minor: -1_308_567, description: "SAMPLE LONG HAUL", category: "Entertainment" },
  ]);
  sql(`update public.transactions set trip_id = ${trip},
    trip_category_id = (select id from public.trip_categories where trip_id = ${trip}) where id = '${LONG_HAUL}'`);

  await page.goto("/trips", { waitUntil: "networkidle" });
  await page.getByRole("link", { name: TRIP }).click();
  const total = page.getByRole("region", { name: "Trip total" });
  await expect(total).toContainText("$13,085.67 spent, $2,285.67 over.");
  await expectTextsApart(page, total);
  await picture(page, total, "trp-01-narrow");
});

test("RUL-07 the parts of the share stay apart at every window width", async ({ page }) => {
  // On the first days of a month, the seed has nothing in it for the share to count.
  const today = new Date().toISOString().slice(0, 10);
  addRows([
    { id: TODAYS_ROW, lastFour: "2222", postedOn: today, minor: -1_250, description: "SAMPLE CORNER SHOP", category: "Groceries" },
  ]);
  sql(`update public.transactions set category_source = 'rule' where id = '${TODAYS_ROW}'`);

  await page.goto("/rules", { waitUntil: "networkidle" });
  const share = page.getByRole("region", { name: "Sorted Automatically" });
  await expect(share.getByText("Chosen by You", { exact: true })).toBeVisible();
  await expectTextsApart(page, share);
  await picture(page, share, "rul-07-narrow");
});

test("SET-10 a savings account and its entered balance stay apart at every window width", async ({ page }) => {
  sql(`insert into public.savings_balances (user_id, account_id, balance_on, amount_minor, currency)
    values (${USER}, ${accountId("5555")}, '${monthsAgo(1)}-10', 985000, 'EUR')`);
  await page.goto("/settings", { waitUntil: "networkidle" });
  const savings = page.getByRole("region", { name: "Savings Balances" });
  await expect(savings.getByText("€9,850.00").first()).toBeVisible();
  await expectTextsApart(page, savings);
  // 744 is a small tablet held upright, where the card is wide and there's no sidebar.
  const entered = savings.getByRole("list", { name: /^Balances entered for/ }).locator("..");
  for (const width of [390, 744, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await expectFillsWidth(entered);
  }
  await picture(page, savings, "set-10-narrow");
});

test("REC-01 the yearly total and its figures stay apart at every window width", async ({ page }) => {
  // A rent every 30 days, and one more row yesterday, so the account's rows reach that far.
  const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
  addRows(
    RENTS.map((rent, index) => ({
      id: rent,
      lastFour: "2222",
      postedOn: daysAgo([70, 40, 10, 1][index]),
      minor: index === 3 ? -500 : -125_000,
      description: index === 3 ? "SAMPLE FLOW KIOSK" : "SAMPLE FLOW LANDLORD",
      category: "Housing",
    })),
  );
  await page.goto("/recurring?view=combined", { waitUntil: "networkidle" });
  const summary = page.getByRole("region", { name: "Recurring summary" });
  await expect(summary).toContainText(/\$[\d,]+\.\d\d a year\./);
  await expectTextsApart(page, summary);
});
