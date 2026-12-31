import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { holdNextSave, letReplySettle, loseNextReply } from "./heldSaves.ts";
import { addRows, choosePayments, monthsAgo, sql, takeRowsOut, USER } from "./ownerRows.ts";
import { expect, test, type Locator, type Page } from "./test.ts";
import { expectNoSidewaysScroll, shotName, WIDTHS } from "./widths.ts";

/**
 * RMB-06 to RMB-11: the owner marks a reimbursement and chooses its payments, in
 * Review and in Edit Row, and what a refused, failed or late reply does. The rows are
 * this file's own, long before the seed's, and go out again after each test.
 */

const PAID = monthsAgo(34);
const BACK = monthsAgo(33);

const DINNER = "00000000-0000-4000-8000-00000000f061";
const NOODLES = "00000000-0000-4000-8000-00000000f062";
const FRIEND = "00000000-0000-4000-8000-00000000f063";
const SECOND = "00000000-0000-4000-8000-00000000f064";
const ADDED = [DINNER, NOODLES, FRIEND, SECOND];

const FRIEND_NAME = "SAMPLE HELPFUL FRIEND";
const SECOND_NAME = "SAMPLE SECOND GUEST";
const DINNER_NAME = "SAMPLE SUSHI NIGHT";
/** The dinner's Part field, by the name a screen reader says. */
const DINNER_PART = new RegExp(`^Part for ${DINNER_NAME}`);
const NO_REPLY = "The server can't be reached. Check your connection and try again.";
const NOT_CHOSEN = "No payment chosen yet. This row counts as income until you choose one.";

test.beforeEach(() => {
  takeRowsOut(ADDED);
  addRows([
    { id: DINNER, lastFour: "1111", postedOn: `${PAID}-26`, minor: -20_000, description: DINNER_NAME, category: "Dining" },
    { id: NOODLES, lastFour: "1111", postedOn: `${PAID}-24`, minor: -3_000, description: "SAMPLE NOODLE BAR", category: "Dining" },
    { id: FRIEND, lastFour: "4444", postedOn: `${BACK}-03`, minor: 10_000, description: FRIEND_NAME },
    { id: SECOND, lastFour: "4444", postedOn: `${BACK}-05`, minor: 15_000, description: SECOND_NAME },
  ]);
});

test.afterEach(() => takeRowsOut(ADDED));

async function picture(page: Page, name: string): Promise<void> {
  const folder = process.env.SANDBOX_SHOT_DIR ?? "sandbox/.shots";
  mkdirSync(folder, { recursive: true });
  // Next's dev badge floats over the page, and it isn't part of the app.
  await page.addStyleTag({ content: "nextjs-portal { display: none; }" });
  await page.screenshot({ path: join(folder, `${name}.png`), animations: "disabled" });
}

/** The links the database holds for the friend's row, such as "10000 10000". */
const storedLinks = () =>
  sql(`select amount_minor || ' ' || counted_minor from public.reimbursement_links where reimbursement_id = '${FRIEND}'`);

const rowOf = (page: Page, name: string): Locator =>
  page.locator("tr, li").filter({ hasText: name }).filter({ visible: true });

// By name, because Choose Payment opens over Edit Row.
const editRow = (page: Page): Locator => page.getByRole("dialog", { name: "Edit Row" });
const choosePayment = (page: Page): Locator =>
  page.getByRole("dialog", { name: "Choose Payment" });

const pick = (page: Page, name: string): Locator =>
  choosePayment(page).getByRole("checkbox", { name: new RegExp(name) });

async function setType(page: Page, type: string): Promise<void> {
  await editRow(page).getByLabel("Type", { exact: true }).selectOption({ label: type });
}

async function saveRow(page: Page): Promise<void> {
  await editRow(page).getByRole("button", { name: "Save Row" }).click();
  await expect(editRow(page)).toHaveCount(0);
}

/** Waits for the page to go quiet, because a click before React attaches is lost. */
async function open(page: Page, path: string): Promise<void> {
  await page.goto(path, { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

/** The friend's row waits in Review, with Choose Payment open and its payments loaded. */
async function openWaiting(page: Page): Promise<Locator> {
  choosePayments(FRIEND, []);
  await open(page, "/review?section=reimbursements");
  await page
    .getByRole("button", { name: new RegExp(`^Choose Payment for ${FRIEND_NAME}`) })
    .click();
  await expect(pick(page, DINNER_NAME)).toBeVisible();
  return choosePayment(page);
}

for (const width of WIDTHS) {
  test(`RMB-06 half of a dinner back, from Review to Budget, at ${width.name} width`, async ({
    page,
  }) => {
    await page.setViewportSize(width.viewport);
    await open(page, "/review");
    const group = page
      .getByRole("region", { name: "Merchants" })
      .getByRole("button", { name: new RegExp(`^${FRIEND_NAME}`) });
    await group.click();
    await page.getByRole("button", { name: new RegExp(`^Change ${FRIEND_NAME}`) }).click();
    await setType(page, "Reimbursement");
    await expect(editRow(page)).toContainText(NOT_CHOSEN);
    await picture(page, shotName("rmb-06-edit-row", width));
    await saveRow(page);
    await expect(group).toHaveCount(0);

    // It waits under its own tab, and counts as income meanwhile.
    await page
      .getByRole("navigation", { name: "Review sections" })
      .getByRole("link", { name: /Reimbursements/ })
      .click();
    await expect(rowOf(page, FRIEND_NAME)).toContainText("$100.00");
    await expect(page.getByText("Counted as income meanwhile").filter({ visible: true })).toBeVisible();
    await expectNoSidewaysScroll(page);
    await picture(page, shotName("rmb-06-tab", width));

    await page
      .getByRole("button", { name: new RegExp(`^Choose Payment for ${FRIEND_NAME}`) })
      .click();
    const dialog = choosePayment(page);
    await expect(pick(page, DINNER_NAME)).not.toBeChecked();
    await expect(pick(page, "SAMPLE NOODLE BAR")).not.toBeChecked();
    await expect(dialog).toContainText("$200.00 left to pay back");
    await pick(page, DINNER_NAME).check();
    await expect(dialog.getByLabel(DINNER_PART)).toHaveValue("100.00");
    await expect(dialog).toContainText("Counts $100.00 of $200.00");
    await picture(page, shotName("rmb-06-choose-payment", width));
    await dialog.getByRole("button", { name: "Save Payments" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(rowOf(page, FRIEND_NAME)).toHaveCount(0);

    await open(page, `/budget?month=${PAID}&view=us`);
    const toggle = page.getByRole("button", { name: "Dining transactions" });
    // 100.00 of the dinner, and 30.00 for the noodles.
    await expect(page.locator("tr, li").filter({ has: toggle })).toContainText("$130.00");
    await toggle.click();
    await expect(page.getByText(/^Paid back \$100\.00 on /).filter({ visible: true })).toHaveCount(1);
    await picture(page, shotName("rmb-06-budget", width));
  });

  test(`RMB-07 Edit Row saves the type and the payments together, at ${width.name} width`, async ({
    page,
  }) => {
    await page.setViewportSize(width.viewport);
    await open(page, `/transactions?month=${BACK}`);
    const edit = page.getByRole("button", { name: `Edit ${FRIEND_NAME}` });
    const paysBack = editRow(page).getByRole("region", { name: "Pays Back" });
    const chooseDinner = async () => {
      await edit.click();
      await setType(page, "Reimbursement");
      await paysBack.getByRole("button", { name: "Choose Payment..." }).click();
      await pick(page, DINNER_NAME).check();
      await choosePayment(page).getByRole("button", { name: "Done" }).click();
      await expect(choosePayment(page)).toHaveCount(0);
      await expect(paysBack).toContainText(DINNER_NAME);
      await expect(paysBack).toContainText("Nothing left over. Not saved yet.");
    };

    await chooseDinner();
    await paysBack.scrollIntoViewIfNeeded();
    await picture(page, shotName("rmb-07-not-saved", width));

    // Opened again, it holds what was just chosen, not what's stored.
    await paysBack.getByRole("button", { name: "Change Payment..." }).click();
    await expect(pick(page, DINNER_NAME)).toBeChecked();
    await choosePayment(page).getByRole("button", { name: "Cancel" }).click();
    await expect(paysBack).toContainText(DINNER_NAME);

    // Cancel throws away the type and the payment.
    await editRow(page).getByRole("button", { name: "Cancel" }).click();
    await expect(rowOf(page, FRIEND_NAME)).toContainText("Needs Review");
    expect(storedLinks()).toBe("");

    await chooseDinner();
    await saveRow(page);
    await expect(rowOf(page, FRIEND_NAME)).toContainText("Pays back");
    expect(storedLinks()).toBe("10000 10000");

    // Another type warns first, and the payment is there again on the way back.
    await edit.click();
    await setType(page, "Income");
    await expect(editRow(page)).toContainText(
      "This reimbursement is linked to a payment. If you change the type, it stops counting against that payment.",
    );
    await picture(page, shotName("rmb-07-warning", width));
    await saveRow(page);
    await expect(rowOf(page, FRIEND_NAME)).not.toContainText("Pays back");

    await edit.click();
    await setType(page, "Reimbursement");
    await expect(paysBack).toContainText(DINNER_NAME);
    await saveRow(page);
    await expect(rowOf(page, FRIEND_NAME)).toContainText("Pays back");
    expect(storedLinks()).toBe("10000 10000");
  });
}

test("RMB-08 parts that add up to too much can't be saved, and a payment used meanwhile is refused", async ({
  page,
}) => {
  const dialog = await openWaiting(page);
  const save = dialog.getByRole("button", { name: "Save Payments" });
  const part = dialog.getByLabel(DINNER_PART);
  await pick(page, DINNER_NAME).check();
  // "15.50" passes through "15.", which is only wrong once the owner stops there.
  const notAnAmount = dialog.getByText("Enter an amount such as 450.00.");
  await part.fill("");
  await part.pressSequentially("15.");
  await expect(save).toBeDisabled();
  await expect(notAnAmount).toHaveCount(0);
  await part.blur();
  await expect(notAnAmount).toBeVisible();
  await part.fill("150");
  await expect(dialog).toContainText(
    "The parts add up to $50.00 more than the reimbursement. Lower a part.",
  );
  await expect(save).toBeDisabled();
  await picture(page, "rmb-08-over");
  await dialog.getByRole("button", { name: "Reset Parts" }).click();
  await expect(part).toHaveValue("100.00");

  // As another tab would.
  choosePayments(SECOND, [{ payment: DINNER, amount: 15_000 }]);
  await save.click();
  await expect(dialog).toContainText(
    "The reimbursement wasn't linked. The parts add up to more than the payment or the reimbursement.",
  );
  // What's left is read again, so the part fits now.
  await expect(dialog).toContainText("$50.00 left to pay back");
  await expect(part).toHaveValue("50.00");
  await picture(page, "rmb-08-refused");
  await save.click();
  await expect(dialog).toHaveCount(0);
  expect(storedLinks()).toBe("5000 5000");
});

test("RMB-09 a failed or lost save keeps the choice, and saving again stores it once", async ({
  page,
}) => {
  const dialog = await openWaiting(page);
  const save = dialog.getByRole("button", { name: "Save Payments" });
  const part = dialog.getByLabel(DINNER_PART);
  await pick(page, DINNER_NAME).check();
  await part.fill("60");

  // Nothing in it can be used while it saves, a second click included.
  const held = await holdNextSave(page);
  await save.dblclick();
  await held.sent;
  await expect(dialog.getByRole("button", { name: "Saving..." })).toBeDisabled();
  await expect(part).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  await held.drop();
  await expect(dialog.getByText(NO_REPLY).first()).toBeVisible();
  await expect(part).toHaveValue("60");
  expect(storedLinks()).toBe("");
  // A failed save reads the payments again, and that isn't the reply to lose.
  await letReplySettle(page);

  // Stored this time, but its reply is lost.
  const { lost } = await loseNextReply(page);
  await save.click();
  await lost;
  await expect(dialog.getByText(NO_REPLY).first()).toBeVisible();
  await expect(part).toHaveValue("60");
  expect(storedLinks()).toBe("6000 6000");

  await save.click();
  await expect(dialog).toHaveCount(0);
  await expect(rowOf(page, FRIEND_NAME)).toHaveCount(0);
  expect(storedLinks()).toBe("6000 6000");
});

const chooseFor = (page: Page, name: string): Locator =>
  page.getByRole("button", { name: new RegExp(`^Choose Payment for ${name}`) });

test("RMB-10 a late reply for one row never fills Choose Payment for another", async ({ page }) => {
  choosePayments(FRIEND, []);
  choosePayments(SECOND, []);
  await open(page, "/review?section=reimbursements");
  const dialog = choosePayment(page);

  const first = await holdNextSave(page);
  await chooseFor(page, FRIEND_NAME).click();
  await first.sent;
  await expect(dialog).toContainText("Loading payments...");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toHaveCount(0);

  // The second row's own read is held too, so only the late reply could fill it.
  const second = await holdNextSave(page);
  await chooseFor(page, SECOND_NAME).click();
  await first.send();
  await second.sent;
  await letReplySettle(page);
  await expect(dialog).toContainText("Loading payments...");
  await expect(dialog).not.toContainText(FRIEND_NAME);

  await second.send();
  await expect(dialog).toContainText(SECOND_NAME);
  await expect(dialog).not.toContainText(FRIEND_NAME);
  await expect(pick(page, DINNER_NAME)).toBeVisible();
});

test("RMB-10 payments with no answer say to reload, and claim nothing about a change", async ({
  page,
}) => {
  choosePayments(FRIEND, []);
  await page.clock.install();
  await open(page, "/review?section=reimbursements");
  const held = await holdNextSave(page);
  await chooseFor(page, FRIEND_NAME).click();
  await held.sent;
  await page.clock.runFor(35_000);

  const dialog = choosePayment(page);
  await expect(dialog).toContainText(
    "This can't be loaded, because the server hasn't answered. Reload the page, then try again.",
  );
  await expect(dialog).not.toContainText("may still be saved");
  await expect(dialog.getByRole("button", { name: "Reload" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Save Payments" })).toBeDisabled();
});

test.describe("the last row of the inbox", () => {
  const HIDING = "flow_refuses_hiding";
  const allowHiding = () => sql(`alter table public.transactions drop constraint if exists ${HIDING}`);
  const setHidden = (ids: string, hidden: boolean) => {
    if (ids !== "") sql(`update public.transactions set hidden = ${hidden} where id in (${ids})`);
  };
  /** The seed's rows that the inbox shows, hidden for this test and shown again after it. */
  let others = "";

  test.beforeEach(() => {
    others = sql(`select coalesce(string_agg(quote_literal(id), ','), '') from public.transactions
      where user_id = ${USER} and not hidden and id <> '${FRIEND}' and (type is null or possible_duplicate
        or type = 'reimbursement' or (type = 'spending' and category_id is null))`);
    setHidden(others, true);
  });

  test.afterEach(() => {
    allowHiding();
    setHidden(others, false);
  });

  test("RMB-11 a save that couldn't hide the last row says so, though the inbox is done", async ({ page }) => {
    await open(page, "/review");
    // The only group there is opens by itself.
    await page.getByRole("button", { name: new RegExp(`^Change ${FRIEND_NAME}`) }).click();
    await setType(page, "Reimbursement");
    await editRow(page).getByRole("button", { name: "Choose Payment..." }).click();
    await pick(page, DINNER_NAME).check();
    await choosePayment(page).getByRole("button", { name: "Done" }).click();
    await editRow(page).getByLabel("Hide this row from totals").check();

    // The payment is stored first, and hiding comes last. Only that is refused.
    sql(`alter table public.transactions add constraint ${HIDING} check (not hidden or id <> '${FRIEND}') not valid`);
    await editRow(page).getByRole("button", { name: "Save Row" }).click();
    const failure = editRow(page).getByText(
      "The reimbursement was saved, but the row wasn't hidden, so it's showing now. Try again.",
    );
    await expect(failure).toBeVisible();
    // The list behind the dialog has caught up by then, and the row has left it.
    await expect(page.getByText("All rows are reviewed")).toHaveCount(1);
    await letReplySettle(page);
    await expect(failure).toBeVisible();
    expect(storedLinks()).toBe("10000 10000");
    await picture(page, "rmb-11-not-hidden");

    allowHiding();
    await saveRow(page);
    await expect(page.getByRole("heading", { name: "All rows are reviewed" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Review sections" })).toHaveCount(0);
    expect(sql(`select hidden from public.transactions where id = '${FRIEND}'`)).toBe("t");
  });
});
