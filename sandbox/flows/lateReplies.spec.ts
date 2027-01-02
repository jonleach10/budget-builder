import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Locator, type Page } from "./test.ts";
import { holdNextSave, letReplySettle } from "./heldSaves.ts";
import { pageNotice as notice } from "./notice.ts";
import { addRows, monthsAgo, splitRow, sql, takeRowsOut } from "./ownerRows.ts";
import { PHONE, shotName, WIDTHS } from "./widths.ts";

/**
 * LATE-01 to LATE-05, LATE-09, LATE-11 and LATE-13: what a slow or failed save does to its form,
 * and to whatever is open by then. Each save is held in the browser. A flow
 * drops it, saves what's already stored, or puts back what it changed, except
 * the accepts, which use merchants no other flow does.
 */

const NO_REPLY = "The server can't be reached. Check your connection and try again.";
const NO_ANSWER =
  "The server hasn't answered, so this change may still be saved. Reload the page to check.";

function lastMonth(): string {
  const now = new Date();
  const start = new Date(Date.UTC(now.getFullYear(), now.getMonth() - 1, 1));
  return start.toISOString().slice(0, 7);
}

/** Only on request, for a PR's Proof: these states show only during a save. */
async function picture(page: Page, name: string): Promise<void> {
  const folder = process.env.SANDBOX_SHOT_DIR;
  if (!folder) return;
  mkdirSync(folder, { recursive: true });
  // Next's dev badge floats over the page, and it isn't part of the app.
  await page.addStyleTag({ content: "nextjs-portal { display: none; }" });
  await page.screenshot({ path: join(folder, `${name}.png`), animations: "disabled" });
}

const dialogOn = (page: Page): Locator =>
  page.getByRole("dialog").or(page.getByRole("alertdialog"));

const merchants = (page: Page): Locator => page.getByRole("region", { name: "Merchants" });

const groupButton = (page: Page, name: string): Locator =>
  merchants(page).getByRole("button", { name: new RegExp(`^${name}`) });

type DialogCase = {
  name: string;
  path: string;
  open: (page: Page) => Promise<void>;
  submit: string;
  /** Changes the form before saving, and gives the field it typed in. */
  fill?: (dialog: Locator) => Promise<Locator>;
  shot?: string;
};

const fillField =
  (label: string, text = "Never saved") =>
  async (dialog: Locator): Promise<Locator> => {
    const field = dialog.getByLabel(label, { exact: true });
    await field.fill(text);
    return field;
  };

const press =
  (name: string | RegExp) =>
  async (page: Page): Promise<void> => {
    await page.getByRole("button", { name, exact: true }).first().click();
  };

const DIALOGS: readonly DialogCase[] = [
  {
    name: "Add Account",
    path: "/accounts",
    open: press("Add Account"),
    submit: "Add Account",
    async fill(dialog) {
      await dialog.getByLabel("Last Four Digits").fill("9090");
      return fillField("Name")(dialog);
    },
    shot: "late-add-account",
  },
  {
    name: "Rename Account",
    path: "/accounts",
    open: press("Rename Account"),
    submit: "Save",
    fill: fillField("Name"),
  },
  {
    name: "Switch to US Only",
    path: "/settings",
    open: press("Switch to US Only..."),
    submit: "Switch to US Only",
    shot: "late-countries",
  },
  {
    name: "Edit Row",
    path: `/transactions?month=${lastMonth()}`,
    open: press(/^Edit SAMPLE BOOKS/),
    submit: "Save Row",
    fill: fillField("Label"),
    shot: "late-edit-row",
  },
  {
    // Its Paid Back section links to another month.
    name: "Edit Row on a payment that was paid back",
    path: `/transactions?month=${monthsAgo(14)}`,
    open: press("Edit SAMPLE HARBOR GRILL"),
    submit: "Save Row",
    fill: fillField("Label"),
  },
  {
    name: "Label All Rows",
    path: "/review",
    open: press("Change All"),
    submit: "Save Label",
    fill: fillField("Label"),
  },
  {
    name: "Add Rule",
    path: "/rules",
    open: press("Add Rule"),
    submit: "Save Rule",
    fill: fillField("Value"),
  },
  {
    name: "Edit Rule",
    path: "/rules",
    open: press("Edit"),
    submit: "Save Rule",
    fill: fillField("Value"),
    shot: "late-edit-rule",
  },
  {
    name: "Delete Rule",
    path: "/rules",
    open: press(/^Delete /),
    submit: "Delete Rule",
    shot: "late-delete-rule",
  },
];

/** Nothing in the dialog can be used, and nothing closes it. */
async function expectLocked(page: Page, dialog: Locator): Promise<void> {
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeDisabled();
  for (const control of await dialog.locator("input, select, button").all()) {
    await expect(control).toBeDisabled();
  }
  const address = page.url();
  for (const link of await dialog.getByRole("link").all()) {
    // Forced, because the browser waits for a link that says it's unavailable.
    await link.click({ force: true });
    await letReplySettle(page);
    await expect(dialog).toBeVisible();
    expect(page.url(), "a link in the dialog leads nowhere").toBe(address);
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  // The corner is outside every dialog but the ones that fill a phone.
  await page.mouse.click(3, 3);
  await expect(dialog).toBeVisible();
  // With nothing to move to, Tab doesn't reach the page behind.
  await page.keyboard.press("Tab");
  expect(await focusIsIn(dialog), "focus stays in the dialog").toBe(true);
}

function focusIsIn(dialog: Locator): Promise<boolean> {
  return dialog.evaluate((node) => node.contains(document.activeElement));
}

// LATE-01
for (const width of WIDTHS) {
  test.describe(`on a ${width.name}`, () => {
    test.use({ viewport: width.viewport });

    for (const { name, path, open, submit, fill, shot } of DIALOGS) {
      test(`${name} can't be closed or changed while it saves, and says when the save fails`, async ({
        page,
      }) => {
        await page.goto(path);
        await open(page);
        const dialog = dialogOn(page);
        await expect(dialog).toBeVisible();
        const field = await fill?.(dialog);
        const typed = await field?.inputValue();

        const save = await holdNextSave(page);
        await dialog.getByRole("button", { name: submit, exact: true }).click();
        await save.sent;
        await expectLocked(page, dialog);
        if (shot) await picture(page, shotName(`${shot}-saving`, width));

        await save.drop();
        await expect(dialog.getByText(NO_REPLY)).toBeVisible();
        if (field) await expect(field).toHaveValue(typed ?? "");
        await expect(dialog.getByRole("button", { name: submit, exact: true })).toBeEnabled();
        if (shot) await picture(page, shotName(`${shot}-failed`, width));

        await dialog.getByRole("button", { name: "Cancel" }).click();
        await expect(dialog).toBeHidden();
        await open(page);
        await expect(dialog).toBeVisible();
        await expect(dialog.getByText(NO_REPLY)).toHaveCount(0);
        if (field) await expect(field).not.toHaveValue(typed ?? "");

        // Escape works again too.
        await page.keyboard.press("Escape");
        await expect(dialog).toBeHidden();
      });
    }
  });
}

test("a failed save gives the keyboard back to the field it was sent from", async ({ page }) => {
  await page.goto("/accounts");
  await page.getByRole("button", { name: "Rename Account" }).click();
  const name = dialogOn(page).getByLabel("Name", { exact: true });
  await name.fill("Never");

  const save = await holdNextSave(page);
  await name.press("Enter");
  await save.sent;
  await expect(name).toBeDisabled();
  await save.drop();

  await expect(name).toBeFocused();
  await page.keyboard.type(" saved");
  await expect(name).toHaveValue("Never saved");
});

// LATE-02
test("a save with no answer lets go of its dialog, and its late reply changes nothing", async ({
  page,
}) => {
  await page.clock.install();
  await page.goto("/accounts");
  const open = page.getByRole("button", { name: "Rename Account" });
  const dialog = dialogOn(page);
  const name = dialog.getByLabel("Name", { exact: true });

  // Saves the name it already has, so no row changes.
  await open.click();
  const save = await holdNextSave(page);
  await dialog.getByRole("button", { name: "Save" }).click();
  await save.sent;
  const cancel = dialog.getByRole("button", { name: "Cancel" });
  await page.clock.runFor(25_000);
  await expect(cancel).toBeDisabled();
  await page.clock.runFor(10_000);
  await expect(dialog.getByText(NO_ANSWER)).toBeVisible();
  await picture(page, "late-no-answer");

  await cancel.click();
  await expect(dialog).toBeHidden();
  await open.click();
  await expect(dialog.getByText(NO_ANSWER)).toHaveCount(0);
  await name.fill("Half typed");
  await save.send();
  await letReplySettle(page);
  await expect(name).toHaveValue("Half typed");
});

// LATE-03
test("a late accept leaves another open group, and its choice, alone", async ({ page }) => {
  await page.goto("/review");
  const category = merchants(page).getByLabel("Category").filter({ visible: true });
  await groupButton(page, "SAMPLE FUEL").click();
  await expect(groupButton(page, "SAMPLE FUEL")).toHaveAttribute("aria-expanded", "true");
  await category.selectOption({ label: "Gas" });

  const save = await holdNextSave(page);
  await page.getByRole("button", { name: /^Accept \d+ Rows?$/ }).click();
  await save.sent;
  await groupButton(page, "Muster Tankstelle").click();
  await expect(groupButton(page, "Muster Tankstelle")).toHaveAttribute("aria-expanded", "true");
  await category.selectOption({ label: "Gas" });
  await category.focus();
  await save.send();

  await expect(notice(page)).toContainText(/saved/);
  // A list has no half-typed text to lose, and the notice's offer has to come into view.
  await expect(notice(page)).toBeFocused();
  await expect(groupButton(page, "SAMPLE FUEL")).toHaveCount(0);
  await expect(groupButton(page, "Muster Tankstelle")).toHaveAttribute("aria-expanded", "true");
  await expect(category.locator("option:checked")).toHaveText("Gas");
});

test("a refused accept names its group, and leaves the open one alone", async ({ page }) => {
  await page.goto("/review");
  const category = merchants(page).getByLabel("Category").filter({ visible: true });
  await groupButton(page, "SAMPLE MARKET").click();
  await category.selectOption({ label: "Dining" });

  const save = await holdNextSave(page);
  await page.getByRole("button", { name: /^Accept \d+ Rows?$/ }).click();
  await save.sent;
  await groupButton(page, "Muster Tankstelle").click();
  await category.selectOption({ label: "Gas" });
  await save.drop();

  await expect(notice(page)).toHaveText(new RegExp(`^SAMPLE MARKET.* ${NO_REPLY}$`));
  await picture(page, "late-accept-refused");
  await expect(groupButton(page, "SAMPLE MARKET")).toBeVisible();
  await expect(groupButton(page, "Muster Tankstelle")).toHaveAttribute("aria-expanded", "true");
  await expect(category.locator("option:checked")).toHaveText("Gas");
});

test.describe("on a phone, where Edit Row covers the notice", () => {
  test.use({ viewport: PHONE });

  for (const close of ["Save Row", "Cancel"]) {
    test(`an accept refused behind Edit Row shows after ${close}`, async ({ page }) => {
      await page.goto("/review");
      await groupButton(page, "SAMPLE MARKET").click();
      await merchants(page)
        .getByLabel("Category")
        .filter({ visible: true })
        .selectOption({ label: "Dining" });

      const save = await holdNextSave(page);
      await page.getByRole("button", { name: /^Accept \d+ Rows?$/ }).click();
      await save.sent;
      await groupButton(page, "Muster Tankstelle").click();
      const change = merchants(page).getByRole("button", { name: /^Change Muster Tankstelle/ });
      await change.first().click();
      await expect(dialogOn(page)).toBeVisible();
      await save.drop();
      await expect(page.locator('[role="status"]').filter({ hasText: NO_REPLY })).toHaveCount(1);

      await dialogOn(page).getByRole("button", { name: close, exact: true }).click();
      await expect(dialogOn(page)).toBeHidden();
      await expect(notice(page)).toHaveText(new RegExp(`^SAMPLE MARKET.* ${NO_REPLY}$`));
      await expect(notice(page)).toBeInViewport();
      if (close === "Save Row") await picture(page, "late-accept-refused-phone");

      // Seen by now, so the next save's own message takes its place.
      await change.first().click();
      await dialogOn(page).getByRole("button", { name: "Save Row" }).click();
      await expect(notice(page)).toHaveText(/^The row from .* was saved\.$/);
    });
  }
});

// Accepts SAMPLE MARKET, so the flows that need the group come first.
test("a late accept doesn't take the keyboard from a dialog opened since", async ({ page }) => {
  await page.goto("/review");
  await groupButton(page, "SAMPLE MARKET").click();
  await merchants(page)
    .getByLabel("Category")
    .filter({ visible: true })
    .selectOption({ label: "Dining" });

  const save = await holdNextSave(page);
  await page.getByRole("button", { name: /^Accept \d+ Rows?$/ }).click();
  await save.sent;
  await groupButton(page, "Muster Tankstelle").click();
  await merchants(page).getByRole("button", { name: /^Change Muster Tankstelle/ }).first().click();
  const label = dialogOn(page).getByLabel("Label", { exact: true });
  await label.fill("Half ");
  await expect(label, "the field took what was typed").toHaveValue("Half ");
  await save.send();
  await expect(page.locator('[role="status"]').filter({ hasText: /saved/ })).toHaveCount(1);
  await letReplySettle(page);

  await expect(label, "the reply left what was typed").toHaveValue("Half ");
  // Taken away and given back, the field's text would be selected, and replaced here.
  await page.keyboard.type("typed");
  await expect(label).toHaveValue("Half typed");
});

/** The Rename button of one category: a button on a laptop, a pencil on a phone. */
const renameButton = (page: Page, name: string): Locator =>
  page
    .getByRole("row")
    .filter({ has: page.getByRole("button", { name: `Move ${name} up` }) })
    .getByRole("button", { name: "Rename", exact: true })
    .or(page.getByRole("button", { name: `Rename ${name}`, exact: true }));

// LATE-04
for (const width of WIDTHS) {
  test.describe(`on a ${width.name}`, () => {
    test.use({ viewport: width.viewport });

    test("a category's rename stays open until its own reply", async ({ page }) => {
      await page.goto("/settings");
      const field = page.getByRole("textbox", { name: "New name for Dining" });
      const cancel = page.getByRole("button", { name: "Cancel" });
      await renameButton(page, "Dining").click();
      await field.fill("Never saved");

      const failing = await holdNextSave(page);
      await field.press("Enter");
      await failing.sent;
      const saving = page.getByRole("textbox", { name: "New name for" });
      await expect(saving).not.toBeEditable();
      await expect(cancel).toBeDisabled();
      await expect(renameButton(page, "Gas")).toBeDisabled();
      await page.keyboard.press("Escape");
      await expect(saving).toBeVisible();
      await picture(page, shotName("late-rename-category-saving", width));

      await failing.drop();
      await expect(page.getByText(NO_REPLY).filter({ visible: true })).toHaveCount(1);
      await expect(field).toHaveValue("Never saved");
      await expect(field).toBeFocused();
      await expect(renameButton(page, "Gas")).toBeEnabled();
      await cancel.click();
      await expect(field).toHaveCount(0);

      // Saves the name it already has, so no row changes.
      await renameButton(page, "Dining").click();
      await expect(page.getByText(NO_REPLY)).toHaveCount(0);
      await field.press("Enter");
      await expect(field).toHaveCount(0);
      await expect(renameButton(page, "Dining")).toBeEnabled();
    });

    // LATE-05
    test("adding a category keeps the next name typed meanwhile", async ({ page }) => {
      const [one, two, three] = ["One", "Two", "Three"].map((n) => `Late ${width.name} ${n}`);
      await page.goto("/settings");
      const field = page.getByRole("textbox", { name: "New Category" });
      const add = page.getByRole("button", { name: "Add Category" });
      // Text typed before the page runs is lost, and Rename only works once it does.
      await renameButton(page, "Dining").click();
      await page.getByRole("textbox", { name: "New name for Dining" }).press("Escape");
      await field.fill(one);

      const save = await holdNextSave(page);
      await add.click();
      await save.sent;
      await field.fill(two);
      await save.send();
      await expect(add).toBeEnabled();
      await expect(
        page.getByRole("button", { name: `Delete ${one}`, exact: true }),
      ).toBeEnabled();
      await expect(field).toHaveValue(two);

      // With the name it sent still there, the field empties.
      await field.fill(three);
      await add.click();
      await expect(field).toHaveValue("");

      for (const name of [one, three]) {
        await page.getByRole("button", { name: `Delete ${name}`, exact: true }).click();
        await expect(page.getByRole("button", { name: `Delete ${name}`, exact: true })).toHaveCount(0);
        await expect(notice(page)).toContainText("deleted");
        // The last thing used is the button, so the notice comes into view.
        await expect(notice(page)).toBeFocused();
      }
    });

    // LATE-11
    test("a delete's notice doesn't take the keyboard from the next name typed meanwhile", async ({ page }) => {
      const name = `Late ${width.name} Four`;
      await page.goto("/settings", { waitUntil: "networkidle" });
      const field = page.getByRole("textbox", { name: "New Category" });
      const remove = page.getByRole("button", { name: `Delete ${name}`, exact: true });
      await field.fill(name);
      await page.getByRole("button", { name: "Add Category" }).click();
      await expect(field).toHaveValue("");

      const save = await holdNextSave(page);
      await remove.click();
      await save.sent;
      await field.click();
      await page.keyboard.type("Half ");
      await save.send();
      await expect(notice(page)).toContainText("deleted");
      await letReplySettle(page);

      await page.keyboard.type("typed");
      await expect(field).toHaveValue("Half typed");
      await picture(page, shotName("late-delete-typing", width));
      await expect(remove).toHaveCount(0);
    });

    // LATE-09. The other flows need US and Germany, so it's always switched back.
    test("a refused delete behind the Countries dialog shows after the switch", async ({ page }) => {
      const switchTo = async (label: "US Only" | "US and Germany") => {
        await dialogOn(page)
          .getByRole("button", { name: `Switch to ${label}`, exact: true })
          .click();
        await expect(dialogOn(page)).toBeHidden();
      };
      const refused = /This category can't be deleted/;
      await page.goto("/settings");

      const save = await holdNextSave(page);
      await page.getByRole("button", { name: "Delete Dining", exact: true }).click();
      await save.sent;
      await page.getByRole("button", { name: "Switch to US Only..." }).click();
      await expect(dialogOn(page)).toBeVisible();
      await save.send();
      await expect(page.locator('[role="status"]').filter({ hasText: refused })).toHaveCount(1);

      await switchTo("US Only");
      try {
        await expect(notice(page)).toContainText(refused);
        await expect(notice(page)).toBeFocused();
        await expect(notice(page)).toBeInViewport();
        await expect(page.getByRole("button", { name: "Switch to US and Germany..." })).toBeVisible();
        await picture(page, shotName("late-refused-delete", width));
      } finally {
        await page.getByRole("button", { name: "Switch to US and Germany..." }).click();
        await switchTo("US and Germany");
      }
      // Seen by now, so the next success takes its place.
      await expect(notice(page)).toHaveText("Switched to US and Germany.");
    });
  });
}

// LATE-13. Rows of its own, because no seeded row can be refused this way.
test.describe("what the Review Inbox still has to say after a save that failed", () => {
  const SPLIT_ELSEWHERE = "00000000-0000-4000-8000-00000000e401";
  const SAVED_AFTER = "00000000-0000-4000-8000-00000000e402";
  const DUPLICATE = "00000000-0000-4000-8000-00000000e403";
  const ADDED = [SPLIT_ELSEWHERE, SAVED_AFTER, DUPLICATE];

  test.beforeEach(() => {
    const row = { lastFour: "1111", postedOn: `${monthsAgo(1)}-16` };
    takeRowsOut(ADDED);
    addRows([
      { ...row, id: SPLIT_ELSEWHERE, minor: -1_234, description: "[REDACTED]" },
      { ...row, id: SAVED_AFTER, minor: -4_321, description: "[REDACTED]" },
      { ...row, id: DUPLICATE, minor: -1_777, description: "SAMPLE TWICE", category: "Dining" },
    ]);
    sql(`update public.transactions set possible_duplicate = true where id = '${DUPLICATE}'`);
  });
  test.afterEach(() => takeRowsOut(ADDED));

  test("a row saved after a refused one doesn't take the refusal's place", async ({ page }) => {
    await page.goto("/review?section=no-merchant", { waitUntil: "networkidle" });
    const card = (amount: string) =>
      page.getByRole("region", { name: /^Row from / }).filter({ hasText: amount });
    for (const amount of ["-$12.34", "-$43.21"]) {
      await card(amount).getByLabel("Category").selectOption({ label: "Housing" });
    }
    splitRow(SPLIT_ELSEWHERE, [["Sample part", -1_000, "Health"], [null, -234, null]]);

    const held = await holdNextSave(page);
    await card("-$12.34").getByRole("button", { name: "Save Row" }).click();
    await held.sent;
    await card("-$43.21").getByRole("button", { name: "Save Row" }).click();
    await held.send();

    await expect(card("-$43.21")).toHaveCount(0);
    await expect(card("-$12.34")).toHaveCount(0);
    await letReplySettle(page);
    await expect(notice(page)).toContainText("[REDACTED]");
    await expect(notice(page)).toContainText("split");
    expect(sql(`select type from public.transactions where id = '${SAVED_AFTER}'`)).toBe("spending");
  });

  test("Undo that fails can be clicked again", async ({ page }) => {
    await page.goto("/review?section=duplicates", { waitUntil: "networkidle" });
    const row = page
      .getByRole("region", { name: "Possible duplicates" })
      .getByRole("row")
      .filter({ hasText: "SAMPLE TWICE" });
    await row.getByRole("button", { name: "Hide Row" }).click();
    await expect(row).toHaveCount(0);
    const undo = page.getByRole("button", { name: "Undo" });

    const held = await holdNextSave(page);
    await undo.click();
    await held.sent;
    await held.drop();
    await expect(notice(page)).toContainText(NO_REPLY);
    await expect(row).toHaveCount(0);

    await undo.click();
    await expect(row).toHaveCount(1);
    await expect(notice(page)).toHaveText(/^The row from .+ is no longer hidden\.$/);
  });
});
