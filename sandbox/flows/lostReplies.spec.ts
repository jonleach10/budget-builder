import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, fillIn, test, type Page } from "./test.ts";
import { holdNextSave, letReplySettle, loseNextReply, storeWithNoReply } from "./heldSaves.ts";
import { pageNotice } from "./notice.ts";
import { sql, USER } from "./ownerRows.ts";
import { shotName, WIDTHS } from "./widths.ts";

/**
 * LATE-06 to LATE-08, LATE-12, TRP-12 and TRP-13: what the owner can do after a save's reply is late or
 * lost. Each flow saves what's already stored, or puts back what it changed.
 */

const NO_ANSWER =
  "The server hasn't answered, so this change may still be saved. Reload the page to check.";
const RELOAD_FIRST =
  "This change wasn't saved, because the server hasn't answered an earlier one. Reload the page, then try again.";
const EXISTS = "This rule already exists, so it wasn't added again.";

/** Only on request, for a PR's Proof: these states show only after a lost reply. */
async function picture(page: Page, name: string): Promise<void> {
  const folder = process.env.SANDBOX_SHOT_DIR;
  if (!folder) return;
  mkdirSync(folder, { recursive: true });
  // Next's dev badge floats over the page, and it isn't part of the app.
  await page.addStyleTag({ content: "nextjs-portal { display: none; }" });
  await page.screenshot({ path: join(folder, `${name}.png`), animations: "disabled" });
}

/** Counts the saves that leave the browser. */
function countSaves(page: Page): { sent: number } {
  const count = { sent: 0 };
  page.on("request", (request) => {
    if (request.method() === "POST") count.sent += 1;
  });
  return count;
}

const renameAccount = (page: Page) => page.getByRole("button", { name: "Rename Account" });

/** Saves the account's own name, so no row changes, and waits out the limit. */
async function renameWithNoAnswer(page: Page) {
  await page.clock.install();
  await page.goto("/accounts");
  const saves = countSaves(page);
  const dialog = page.getByRole("dialog");
  await renameAccount(page).click();
  const held = await holdNextSave(page);
  await dialog.getByRole("button", { name: "Save" }).click();
  await held.sent;
  await page.clock.runFor(35_000);
  await expect(dialog.getByText(NO_ANSWER)).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  return { held, saves, dialog };
}

// LATE-06
for (const width of WIDTHS) {
  test.describe(`on a ${width.name}`, () => {
    test.use({ viewport: width.viewport });

    test("after a save with no answer, the next one isn't sent, and Reload puts it right", async ({
      page,
    }) => {
      const { saves, dialog } = await renameWithNoAnswer(page);

      await renameAccount(page).click();
      const name = dialog.getByLabel("Name", { exact: true });
      await name.fill("Not sent");
      await dialog.getByRole("button", { name: "Save" }).click();
      await expect(dialog.getByText(RELOAD_FIRST)).toBeVisible();
      await expect(dialog.getByText(NO_ANSWER)).toHaveCount(0);
      await expect(name).toHaveValue("Not sent");
      await expect(name).toBeEditable();
      await letReplySettle(page);
      expect(saves.sent).toBe(1);
      await picture(page, shotName("late-reload-first", width));

      // The dialog still closes, and a new one still can't send.
      await dialog.getByRole("button", { name: "Cancel" }).click();
      await expect(dialog).toBeHidden();
      await renameAccount(page).click();
      await dialog.getByRole("button", { name: "Save" }).click();
      await dialog.getByRole("button", { name: "Reload" }).click();

      await expect(dialog).toBeHidden();
      // A click does nothing until the reloaded page runs.
      await expect(async () => {
        await renameAccount(page).click();
        await expect(dialog).toBeVisible({ timeout: 1_000 });
      }).toPass();
      await expect(name).not.toHaveValue("Not sent");
      await dialog.getByRole("button", { name: "Save" }).click();
      await expect(dialog).toBeHidden();
      expect(saves.sent).toBe(2);
    });
  });
}

test("a late reply puts the page right without a reload", async ({ page }) => {
  const { held, saves, dialog } = await renameWithNoAnswer(page);
  await renameAccount(page).click();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByText(RELOAD_FIRST)).toBeVisible();

  await held.send();
  await letReplySettle(page);
  expect(saves.sent).toBe(1);
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  expect(saves.sent).toBe(2);
});

test("a save with no answer doesn't stop saves on another page", async ({ page }) => {
  const { saves } = await renameWithNoAnswer(page);

  await page.getByRole("link", { name: "Settings" }).click();
  const row = page
    .getByRole("row")
    .filter({ has: page.getByRole("button", { name: "Move Dining up" }) });
  await row.getByRole("button", { name: "Rename", exact: true }).click();
  const field = page.getByRole("textbox", { name: "New name for Dining" });
  await field.press("Enter");
  await expect(field).toHaveCount(0);
  await expect(page.getByText(RELOAD_FIRST)).toHaveCount(0);
  expect(saves.sent).toBe(2);
});

test("after a save with no answer, every other save on the page says to reload", async ({
  page,
}) => {
  await page.clock.install();
  await page.goto("/settings");
  const saves = countSaves(page);
  const row = page
    .getByRole("row")
    .filter({ has: page.getByRole("button", { name: "Move Dining up" }) });
  await row.getByRole("button", { name: "Rename", exact: true }).click();
  const field = page.getByRole("textbox", { name: "New name for Dining" });
  const held = await holdNextSave(page);
  await field.press("Enter");
  await held.sent;
  await page.clock.runFor(35_000);
  await expect(page.getByText(NO_ANSWER).filter({ visible: true })).toHaveCount(1);
  await page.getByRole("button", { name: "Cancel" }).click();

  const add = page.getByRole("textbox", { name: "New Category" });
  await add.fill("Not sent");
  await page.getByRole("button", { name: "Add Category" }).click();
  const shown = page.getByText(RELOAD_FIRST).filter({ visible: true });
  await expect(shown).toHaveCount(1);
  await expect(add).toHaveValue("Not sent");

  // Deleting answers in the page's own notice, which has the button too.
  await page.getByRole("button", { name: "Delete Gas", exact: true }).click();
  const notice = pageNotice(page);
  await expect(notice).toContainText(RELOAD_FIRST);
  await expect(notice.getByRole("button", { name: "Reload" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Delete Gas", exact: true })).toBeVisible();
  await letReplySettle(page);
  expect(saves.sent).toBe(1);
  await picture(page, "late-reload-first-notice");
});

// LATE-07
test("a rule saved again after its reply is lost is stored once", async ({ page }) => {
  const value = "LOST REPLY RULE";
  await page.goto("/rules");
  await page.getByRole("button", { name: "Add Rule", exact: true }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Value", { exact: true }).fill(value);

  const { lost } = await loseNextReply(page);
  await dialog.getByRole("button", { name: "Save Rule" }).click();
  await lost;
  await expect(dialog.getByText("The server can't be reached.")).toBeVisible();
  await dialog.getByRole("button", { name: "Save Rule" }).click();
  await expect(dialog.getByText(EXISTS)).toBeVisible();
  await picture(page, "late-rule-exists");
  await dialog.getByRole("button", { name: "Cancel" }).click();

  await page.reload();
  const rules = page.getByRole("table", { name: "Text Rules" });
  const stored = rules.getByRole("row").filter({ hasText: value });
  await expect(stored).toHaveCount(1);

  await stored.getByRole("button", { name: /^Delete / }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete Rule" }).click();
  await expect(stored).toHaveCount(0);
});

test("TRP-12 a new trip saved again after its reply is lost opens, and a name that's taken is refused", async ({
  page,
}) => {
  const [name, taken] = ["Lost Reply Trip", "Taken Trip"];
  const names = `user_id = ${USER} and name in ('${name}', '${taken}')`;
  const takeOut = () => sql(`delete from public.trips where ${names}`);
  takeOut();
  try {
    sql(`insert into public.trips (user_id, name) values (${USER}, '${taken}')`);
    await page.goto("/trips", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "New Trip" }).click();
    const dialog = page.getByRole("dialog", { name: "New Trip" });
    const create = dialog.getByRole("button", { name: "Create Trip" });
    await fillIn(dialog.getByLabel("Name"), taken);
    await create.click();
    await expect(dialog.getByText("A trip with this name already exists.")).toBeVisible();

    await fillIn(dialog.getByLabel("Name"), name);
    const { lost } = await loseNextReply(page);
    await create.click();
    await lost;
    await expect(dialog.getByText("The server can't be reached.")).toBeVisible();
    // Another name tried in between, and other capitals, still find the trip that was made.
    await fillIn(dialog.getByLabel("Name"), taken);
    await create.click();
    await expect(dialog.getByText("A trip with this name already exists.")).toBeVisible();
    await fillIn(dialog.getByLabel("Name"), name.toUpperCase());
    await create.click();
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    await picture(page, "trp-12-opened");
    expect(sql(`select count(*) from public.trips where user_id = ${USER} and name = '${name}'`)).toBe("1");

    // Made and answered, its name is taken like any other.
    await page.goto("/trips", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "New Trip" }).click();
    await fillIn(dialog.getByLabel("Name"), name);
    await create.click();
    await expect(dialog.getByText("A trip with this name already exists.")).toBeVisible();
    await picture(page, "trp-12-taken");
  } finally {
    takeOut();
  }
});

test("TRP-13 a new trip with no answer opens when it's created again after a reload", async ({ page }) => {
  const [name, taken] = ["No Answer Trip", "Taken Trip"];
  const mine = `from public.trips where user_id = ${USER} and name`;
  const takeOut = () => sql(`delete ${mine} in ('${name}', '${taken}')`);
  takeOut();
  try {
    sql(`insert into public.trips (user_id, name) values (${USER}, '${taken}')`);
    await page.clock.install();
    await page.goto("/trips", { waitUntil: "networkidle" });
    const dialog = page.getByRole("dialog", { name: "New Trip" });
    const create = dialog.getByRole("button", { name: "Create Trip" });
    await page.getByRole("button", { name: "New Trip" }).click();
    await fillIn(dialog.getByLabel("Name"), name);
    const { stored } = await storeWithNoReply(page);
    await create.click();
    await stored;
    await page.clock.runFor(35_000);
    await expect(dialog.getByText(NO_ANSWER)).toBeVisible();
    await picture(page, "trp-13-no-answer");

    await dialog.getByRole("button", { name: "Reload" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("link", { name }).filter({ visible: true })).toBeVisible();
    // A click does nothing until the reloaded page runs.
    await expect(async () => {
      await page.getByRole("button", { name: "New Trip" }).click();
      await expect(dialog).toBeVisible({ timeout: 1_000 });
    }).toPass();
    await fillIn(dialog.getByLabel("Name"), taken);
    await create.click();
    await expect(dialog.getByText("A trip with this name already exists.")).toBeVisible();
    await picture(page, "trp-13-taken");

    await fillIn(dialog.getByLabel("Name"), name);
    await create.click();
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    await picture(page, "trp-13-opened");
    expect(sql(`select count(*) ${mine} = '${name}'`)).toBe("1");
  } finally {
    takeOut();
  }
});

function lastMonth(): string {
  const now = new Date();
  const start = new Date(Date.UTC(now.getFullYear(), now.getMonth() - 1, 1));
  return start.toISOString().slice(0, 7);
}

const LATE_LABEL = "Late label";

/** A row no other flow uses, once a month. Not by role, which an open dialog hides. */
const cinemaRow = (page: Page) => page.locator("tr").filter({ hasText: "SAMPLE CINEMA" });

/** Labels the row in Edit Row, and waits out the limit with the dialog open. */
async function labelWithNoAnswer(page: Page) {
  await page.clock.install();
  await page.goto(`/transactions?month=${lastMonth()}`);
  const dialog = page.getByRole("dialog");
  const label = dialog.getByLabel("Label", { exact: true });
  const saveRow = async () => {
    await dialog.getByRole("button", { name: "Save Row" }).click();
  };
  await cinemaRow(page).getByRole("button", { name: /^Edit / }).click();
  await label.fill(LATE_LABEL);
  const held = await holdNextSave(page);
  await saveRow();
  await held.sent;
  await page.clock.runFor(35_000);
  await expect(dialog.getByText(NO_ANSWER)).toBeVisible();
  return { held, dialog, label, saveRow };
}

// LATE-08
test("a label stored by a late reply stays when the next save changes only the category", async ({
  page,
}) => {
  const { held, dialog, label, saveRow } = await labelWithNoAnswer(page);
  const category = dialog.getByLabel("Category", { exact: true });
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();

  // Opened again before the reply, so it shows the row as it was.
  await cinemaRow(page).getByRole("button", { name: /^Edit / }).click();
  await expect(label).toHaveValue("");
  await held.send();
  await expect(cinemaRow(page)).toContainText(LATE_LABEL);
  await category.selectOption({ label: "Dining" });
  await saveRow();
  await expect(dialog).toBeHidden();

  await page.reload();
  await expect(cinemaRow(page)).toContainText("Dining");
  await expect(cinemaRow(page)).toContainText(LATE_LABEL);

  // Puts the row back.
  await cinemaRow(page).getByRole("button", { name: /^Edit / }).click();
  await label.fill("");
  await category.selectOption({ label: "Entertainment" });
  await saveRow();
  await expect(dialog).toBeHidden();
});

test("a label stored by a late reply can be taken back in the dialog that sent it", async ({
  page,
}) => {
  const { held, dialog, label, saveRow } = await labelWithNoAnswer(page);
  await held.send();
  await expect(cinemaRow(page)).toContainText(LATE_LABEL);
  await label.fill("");
  await saveRow();
  await expect(dialog).toBeHidden();

  await page.reload();
  await expect(cinemaRow(page)).toBeVisible();
  await expect(cinemaRow(page)).not.toContainText(LATE_LABEL);
});

// LATE-12
test("a label and hiding stored by a save whose reply was lost can be taken back in the same dialog", async ({
  page,
}) => {
  await page.goto(`/transactions?month=${lastMonth()}`, { waitUntil: "networkidle" });
  const dialog = page.getByRole("dialog");
  const label = dialog.getByLabel("Label", { exact: true });
  const hide = dialog.getByLabel("Hide this row from totals");
  await cinemaRow(page).getByRole("button", { name: /^Edit / }).click();
  await label.fill(LATE_LABEL);
  await hide.check();
  const { lost } = await loseNextReply(page);
  await dialog.getByRole("button", { name: "Save Row" }).click();
  await lost;
  await expect(dialog).toContainText("The server can't be reached.");

  // Both look as they did at first, and the page can't know that they were stored.
  await label.fill("");
  await hide.uncheck();
  await dialog.getByRole("button", { name: "Save Row" }).click();
  await expect(dialog).toBeHidden();

  await page.reload();
  await expect(cinemaRow(page)).toBeVisible();
  await expect(cinemaRow(page)).not.toContainText(LATE_LABEL);
});
