import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { accountId, addRows, monthsAgo, sql, takeRowsOut, USER } from "./ownerRows.ts";
import { newestFromBank, shown, tileOf } from "./savings.ts";
import { expect, test, type Locator, type Page } from "./test.ts";
import { expectNoSidewaysScroll, shotName, WIDTHS } from "./widths.ts";

/**
 * OVR-06 and SET-10: a balance entered for the German savings account, on the
 * Overview and on Settings. No screen enters one yet, so the balances and the
 * account's rows go straight into the sandbox's database, and come out again.
 */

const id = (last: string) => `00000000-0000-4000-8000-00000000${last}`;
const [EARLY, BEFORE, HIDDEN, INTEREST] = [id("f0e1"), id("f0e2"), id("f0e3"), id("f0e4")];
const ROWS = [EARLY, BEFORE, HIDDEN, INTEREST];
const [ENTRY, OLD_ENTRY] = [id("f0e5"), id("f0e6")];

const LAST = monthsAgo(1);
const MONTH_BEFORE = monthsAgo(2);
const ENTERED_ON = `${LAST}-10`;
const OLD_ENTERED_ON = `${monthsAgo(6)}-28`;

const setCountries = (countries: "us-only" | "us-and-germany") =>
  sql(`update public.settings set countries = '${countries}' where user_id = ${USER}`);

function takeAllOut(): void {
  sql(`delete from public.savings_balances where id in ('${ENTRY}', '${OLD_ENTRY}')`);
  takeRowsOut(ROWS);
}

/** €9,850.00 at the end of the 10th. Then €200.00 goes out, on a row that's hidden, and €12.40 comes in. */
function addEntries(): void {
  const euros = (minor: number) => ({ rate: "1.08", baseMinor: Math.round(minor * 1.08) });
  const row = (rowId: string, postedOn: string, minor: number, description: string) => ({
    id: rowId,
    lastFour: "5555",
    postedOn,
    minor,
    description,
    euro: euros(minor),
  });
  addRows([
    row(EARLY, `${MONTH_BEFORE}-15`, 5_000, "MUSTER EINZAHLUNG"),
    row(BEFORE, `${LAST}-05`, 10_000, "MUSTER SPARPLAN"),
    row(HIDDEN, `${LAST}-12`, -20_000, "MUSTER ABBUCHUNG"),
    row(INTEREST, `${LAST}-20`, 1_240, "MUSTER ZINSEN"),
  ]);
  sql(`update public.transactions set hidden = true where id = '${HIDDEN}'`);
  sql(`
    insert into public.savings_balances (id, user_id, account_id, balance_on, amount_minor, currency)
    values ('${ENTRY}', ${USER}, ${accountId("5555")}, '${ENTERED_ON}', 985000, 'EUR'),
      ('${OLD_ENTRY}', ${USER}, ${accountId("5555")}, '${OLD_ENTERED_ON}', 900000, 'EUR')`);
}

test.beforeEach(takeAllOut);

test.afterEach(() => {
  setCountries("us-and-germany");
  takeAllOut();
});

/** Only on request, for a PR's Proof. */
async function picture(page: Page, subject: Locator, name: string): Promise<void> {
  const folder = process.env.SANDBOX_SHOT_DIR;
  if (!folder) return;
  mkdirSync(folder, { recursive: true });
  // Next's dev badge floats over the page, and it isn't part of the app.
  await page.addStyleTag({ content: "nextjs-portal { display: none; }" });
  await subject.scrollIntoViewIfNeeded();
  await page.screenshot({ path: join(folder, `${name}.png`), animations: "disabled" });
}

async function openOverview(page: Page, month: string, view: string): Promise<Locator> {
  await page.goto(`/?month=${month}&view=${view}`, { waitUntil: "networkidle" });
  return tileOf(page, "Savings Balance");
}

async function openSection(page: Page): Promise<Locator> {
  await page.goto("/settings", { waitUntil: "networkidle" });
  return page.getByRole("region", { name: "Savings Balances" });
}

/** An account's own item in the section, with everything under it. */
const accountIn = (section: Locator, page: Page, name: string) =>
  section
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { level: 3, name, exact: true }) });

for (const width of WIDTHS) {
  test.describe(`on a ${width.name}`, () => {
    test.use({ viewport: width.viewport });

    test("OVR-06 an entered balance shows in Germany and Combined, forward and back", async ({ page }) => {
      addEntries();

      const germany = await openOverview(page, LAST, "germany");
      await expect(germany).toHaveText(`Savings Balance€9,662.40As of ${shown(`${LAST}-20`)}`);
      await expectNoSidewaysScroll(page);
      await picture(page, germany, shotName("ovr-06-germany", width));

      // Worked back through the row of the 5th, to a month that ended before the entry.
      await page.getByRole("link", { name: "Previous month" }).click();
      await expect(germany).toHaveText(
        `Savings Balance€9,750.00As of ${shown(`${MONTH_BEFORE}-15`)}`,
      );

      // $8,009.36, and €9,662.40 at 1.08.
      const combined = await openOverview(page, LAST, "combined");
      await expect(combined).toHaveText(
        `Savings Balance$18,444.75US as of ${shown(`${LAST}-27`)}, Germany as of ${shown(`${LAST}-20`)}`,
      );
      await expectNoSidewaysScroll(page);
      await picture(page, combined, shotName("ovr-06-combined", width));
    });

    test("SET-10 Settings lists each savings account's balance, source and entries", async ({ page }) => {
      const bank = newestFromBank();
      const chaseText = `Sandbox SavingsEnding 4444 · USD${bank.amount}From the bank, ${bank.day}`;
      const german = "Sandbox Commerzbank Savings";

      let section = await openSection(page);
      await expect(section.getByText(/^Commerzbank files have no balance, so enter one/)).toBeVisible();
      await expect(accountIn(section, page, "Sandbox Savings")).toHaveText(chaseText);
      await expect(accountIn(section, page, german)).toHaveText(
        `${german}Ending 5555 · EURNo balance yetEnter the balance from your banking app for any recent date.`,
      );
      await expectNoSidewaysScroll(page);
      await picture(page, section, shotName("set-10-empty", width));

      addEntries();
      section = await openSection(page);
      await expect(accountIn(section, page, german)).toHaveText(
        `${german}Ending 5555 · EUR€9,662.40From your entry on ${shown(ENTERED_ON)}, plus 2 rows` +
          `Balances You Entered${shown(ENTERED_ON)}€9,850.00${shown(OLD_ENTERED_ON)}€9,000.00`,
      );
      await expectNoSidewaysScroll(page);
      await picture(page, accountIn(section, page, german), shotName("set-10-entries", width));

      setCountries("us-only");
      section = await openSection(page);
      await expect(section.getByRole("heading", { level: 3 })).toHaveText(["Sandbox Savings"]);
      await expect(section).not.toContainText(/German|Commerzbank|EUR|€|5555/);
      await expectNoSidewaysScroll(page);
      await picture(page, section, shotName("set-10-us-only", width));
    });
  });
}
