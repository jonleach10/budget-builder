import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { accountId, addRows, monthsAgo, sql, takeRowsOut, USER } from "./ownerRows.ts";
import { loseNextReply } from "./heldSaves.ts";
import { newestFromBank, shown, tileOf } from "./savings.ts";
import { expect, test, type Locator, type Page } from "./test.ts";
import { DESKTOP, expectNoSidewaysScroll, shotName, WIDTHS } from "./widths.ts";

/**
 * OVR-06, and SET-10 to SET-12: balances entered for the German savings account, on the
 * Overview and on Settings. SET-11 enters its own. The others put theirs and the
 * account's rows straight into the sandbox's database. All of it comes out again.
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

/** Whether the German account is a savings account, as the seed has it. */
const setSavings = (isSavings: boolean) =>
  sql(`update public.accounts set is_savings = ${isSavings} where id = ${accountId("5555")}`);

function takeAllOut(): void {
  // The seed enters none, so every one is this file's.
  sql(`delete from public.savings_balances where user_id = ${USER}`);
  takeRowsOut(ROWS);
  setSavings(true);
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

const GERMAN = "Sandbox Commerzbank Savings";

async function fillBalance(fields: Locator, day: string, amount: string): Promise<void> {
  await fields.getByLabel("Date").fill(day);
  await fields.getByLabel("Amount").fill(amount);
}

/** After today in every time zone, whichever the browser is in. */
const dayAfterTomorrow = () => new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);

/** What the database holds of the balances entered, oldest first. */
const storedEntries = () =>
  sql(`select string_agg(balance_on || ' ' || amount_minor, ', ' order by balance_on)
    from public.savings_balances where user_id = ${USER}`);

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
      const chaseText = `Sandbox SavingsEnding 4444 · USD${bank.amount}From the bank, ${bank.day}Enter Balance`;
      const german = GERMAN;

      let section = await openSection(page);
      await expect(section.getByText(/^Commerzbank files have no balance, so enter one/)).toBeVisible();
      await expect(accountIn(section, page, "Sandbox Savings")).toHaveText(chaseText);
      await expect(accountIn(section, page, german)).toHaveText(
        `${german}Ending 5555 · EURNo balance yetEnter the balance from your banking app for any recent date.Enter Balance`,
      );
      await expectNoSidewaysScroll(page);
      await picture(page, section, shotName("set-10-empty", width));

      addEntries();
      section = await openSection(page);
      await expect(accountIn(section, page, german)).toHaveText(
        `${german}Ending 5555 · EUR€9,662.40From your entry on ${shown(ENTERED_ON)}, plus 2 rowsEnter Balance` +
          `Balances You Entered${shown(ENTERED_ON)}€9,850.00Edit${shown(OLD_ENTERED_ON)}€9,000.00Edit`,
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

    test("SET-11 a balance is entered, replaced, corrected and deleted, each after a look", async ({ page }) => {
      addEntries();
      const [NEW_DAY, MOVED_DAY] = [`${LAST}-20`, `${LAST}-21`];
      const section = await openSection(page);
      const german = accountIn(section, page, GERMAN);
      const enter = section.getByRole("button", { name: `Enter Balance for ${GERMAN}` });
      const dialog = page.getByRole("dialog", { name: "Enter Balance" });

      // A day to come is refused beside the date, and nothing is stored.
      await enter.click();
      await expect(dialog).toContainText(
        "Import the latest statement first, or earlier month-ends can be wrong. A balance for today counts as the one at the end of the day.",
      );
      // A phone's number keypad can't type a balance below zero, so it isn't asked for.
      await expect(dialog.getByLabel("Amount")).not.toHaveAttribute("inputmode");
      await fillBalance(dialog, dayAfterTomorrow(), "9700");
      await dialog.getByRole("button", { name: "Save Balance" }).click();
      await expect(dialog).toContainText("That date is after today. Enter today or an earlier date.");
      expect(storedEntries()).toBe(`${OLD_ENTERED_ON} 900000, ${ENTERED_ON} 985000`);

      await fillBalance(dialog, NEW_DAY, "9,700.00");
      await expect(dialog).not.toContainText("That date is after today.");
      await picture(page, dialog, shotName("set-11-enter", width));
      await dialog.getByRole("button", { name: "Save Balance" }).click();
      await expect(section.getByRole("status")).toHaveText(
        `The ${shown(NEW_DAY)} balance of €9,700.00 is saved.`,
      );
      await expect(german).toContainText(`€9,700.00From your entry on ${shown(NEW_DAY)}`);

      // The same day again says so first, and the button says what it does.
      await enter.click();
      await fillBalance(dialog, NEW_DAY, "9710.5");
      await expect(dialog).toContainText(
        `${shown(NEW_DAY)} already has a balance of €9,700.00. Saving replaces it.`,
      );
      await picture(page, dialog, shotName("set-11-replace", width));
      await dialog.getByRole("button", { name: "Replace Balance" }).click();
      await expect(section.getByRole("status")).toHaveText(
        `The ${shown(NEW_DAY)} balance of €9,700.00 is now €9,710.50. Month-ends for ${GERMAN} are updated.`,
      );
      await expect(german).toContainText(`€9,710.50From your entry on ${shown(NEW_DAY)}`);
      expect(storedEntries()).toBe(
        `${OLD_ENTERED_ON} 900000, ${ENTERED_ON} 985000, ${NEW_DAY} 971050`,
      );

      // Corrected in its own row, then shown old beside new before it's saved.
      await section.getByRole("button", { name: `Edit the ${shown(NEW_DAY)} balance` }).click();
      const fields = section.getByRole("form", { name: `Edit the ${shown(NEW_DAY)} balance` });
      await expect(fields.getByLabel("Date")).toBeFocused();
      await fillBalance(fields, ENTERED_ON, "9720");
      await fields.getByRole("button", { name: "Save" }).click();
      await expect(fields).toContainText(`${shown(ENTERED_ON)} already has a balance of €9,850.00.`);
      await fillBalance(fields, MOVED_DAY, "9720");
      await expect(fields).not.toContainText("already has a balance");
      await picture(page, german, shotName("set-11-edit", width));
      await expectNoSidewaysScroll(page);
      await fields.getByRole("button", { name: "Save" }).click();
      const correction = page.getByRole("dialog", { name: "Correct Balance" });
      await expect(correction.getByRole("row", { name: /^Date/ })).toHaveText(
        `Date${shown(NEW_DAY)}${shown(MOVED_DAY)}`,
      );
      await expect(correction.getByRole("row", { name: /^Amount/ })).toHaveText("Amount€9,710.50€9,720.00");
      await picture(page, correction, shotName("set-11-correct", width));
      await correction.getByRole("button", { name: "Save Correction" }).click();
      await expect(section.getByRole("status")).toHaveText(
        `The ${shown(NEW_DAY)} balance of €9,710.50 is now €9,720.00 on ${shown(MOVED_DAY)}. Month-ends for ${GERMAN} are updated.`,
      );
      await picture(page, german, shotName("set-11-corrected", width));
      await expectNoSidewaysScroll(page);

      const tile = await openOverview(page, LAST, "germany");
      await expect(tile).toHaveText(`Savings Balance€9,720.00As of ${shown(MOVED_DAY)}`);

      // The question names the nearest entry, which takes over.
      await openSection(page);
      await section.getByRole("button", { name: `Delete the ${shown(MOVED_DAY)} balance` }).click();
      const question = page.getByRole("alertdialog", { name: "Delete Balance" });
      await expect(question).toContainText(
        `This deletes the balance you entered for ${GERMAN} on ${shown(MOVED_DAY)}: €9,720.00. Month-ends then come from your ${shown(ENTERED_ON)} entry.`,
      );
      await picture(page, question, shotName("set-11-delete", width));
      await question.getByRole("button", { name: "Cancel" }).click();
      expect(storedEntries()).toContain(MOVED_DAY);
      // By keyboard, because the bin that had it goes with the entry.
      await section.getByRole("button", { name: `Delete the ${shown(MOVED_DAY)} balance` }).press("Enter");
      await question.getByRole("button", { name: "Delete Balance" }).press("Enter");
      await expect(section.getByRole("status")).toHaveText(
        `The ${shown(MOVED_DAY)} balance of €9,720.00 was deleted.`,
      );
      await expect(german).toContainText(`€9,662.40From your entry on ${shown(ENTERED_ON)}, plus 2 rows`);
      await expect(section.getByRole("status")).toBeFocused();
      expect(storedEntries()).toBe(`${OLD_ENTERED_ON} 900000, ${ENTERED_ON} 985000`);
    });
  });
}

test.describe("at desktop width", () => {
  test.use({ viewport: DESKTOP });

  test("SET-12 a balance changed elsewhere is never overwritten, and a lost reply is saved once", async ({ page }) => {
    addEntries();
    const section = await openSection(page);
    const remove = section.getByRole("button", { name: `Delete the ${shown(ENTERED_ON)} balance` });
    const question = page.getByRole("alertdialog", { name: "Delete Balance" });

    // As another tab would.
    await remove.click();
    sql(`update public.savings_balances set amount_minor = 985100 where id = '${ENTRY}'`);
    await question.getByRole("button", { name: "Delete Balance" }).click();
    await expect(question).toContainText("Nothing was deleted, because this balance has changed.");
    // The question holds the new amount by now, so it's never about an old one.
    await expect(question).toContainText("€9,851.00");
    expect(storedEntries()).toBe(`${OLD_ENTERED_ON} 900000, ${ENTERED_ON} 985100`);
    await question.getByRole("button", { name: "Cancel" }).click();

    await section.getByRole("button", { name: `Enter Balance for ${GERMAN}` }).click();
    const dialog = page.getByRole("dialog", { name: "Enter Balance" });
    await fillBalance(dialog, `${LAST}-20`, "9700");
    const { lost } = await loseNextReply(page);
    await dialog.getByRole("button", { name: "Save Balance" }).click();
    await lost;
    await expect(dialog).toContainText("The server can't be reached. Check your connection and try again.");
    await dialog.getByRole("button", { name: "Save Balance" }).click();
    await expect(dialog).toHaveCount(0);
    const kept = `${ENTERED_ON} 985100, ${LAST}-20 970000`;
    expect(storedEntries()).toBe(`${OLD_ENTERED_ON} 900000, ${kept}`);
    // The list comes after the result, and has to be in before the next change elsewhere.
    await expect(accountIn(section, page, GERMAN)).toContainText(
      `€9,700.00From your entry on ${shown(`${LAST}-20`)}`,
    );

    // The question goes with its entry, so the section says why nothing was saved.
    const editOld = `Edit the ${shown(OLD_ENTERED_ON)} balance`;
    await section.getByRole("button", { name: editOld }).click();
    const fields = section.getByRole("form", { name: editOld });
    await fillBalance(fields, OLD_ENTERED_ON, "9100");
    await fields.getByRole("button", { name: "Save" }).click();
    const correction = page.getByRole("dialog", { name: "Correct Balance" });
    await expect(correction).toBeVisible();
    sql(`delete from public.savings_balances where id = '${OLD_ENTRY}'`);
    await correction.getByRole("button", { name: "Save Correction" }).click();
    await expect(correction).toHaveCount(0);
    await expect(section.getByRole("status")).toHaveText(
      "Nothing was saved, because the balances entered for this account have changed. Check them, then try again.",
    );
    await expect(section.getByRole("status")).toBeFocused();
    expect(storedEntries()).toBe(kept);

    // The same with its account.
    await section.getByRole("button", { name: `Enter Balance for ${GERMAN}` }).click();
    await fillBalance(dialog, `${LAST}-22`, "9800");
    setSavings(false);
    await dialog.getByRole("button", { name: "Save Balance" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(section.getByRole("status")).toHaveText(
      "Nothing was saved, because this account is no longer a savings account.",
    );
    await expect(accountIn(section, page, GERMAN)).toHaveCount(0);
    expect(storedEntries()).toBe(kept);
  });
});
