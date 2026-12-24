import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { holdNextSave } from "./heldSaves.ts";
import { openMenu, PHONE } from "./widths.ts";

/**
 * LATE-10: a failure that arrives behind the phone's menu. It's seen once the
 * menu closes, so the same button's next result takes its place. Each flow
 * accepts one PARCELPOINT row, then deletes the rule it added.
 */

const NO_REPLY = "The server can't be reached. Check your connection and try again.";

test.use({ viewport: PHONE });

/** Only on request, for a PR's Proof: this state shows only after a failed save. */
async function picture(page: Page, name: string): Promise<void> {
  const folder = process.env.SANDBOX_SHOT_DIR;
  if (!folder) return;
  mkdirSync(folder, { recursive: true });
  // Next's dev badge floats over the page, and it isn't part of the app.
  await page.addStyleTag({ content: "nextjs-portal { display: none; }" });
  await page.screenshot({ path: join(folder, `${name}.png`), animations: "disabled" });
}

// Inside the page, because Next's dev badge is a status too while it renders.
const notice = (page: Page): Locator => page.getByRole("main").getByRole("status");

const noticeButton = (page: Page, name: string): Locator =>
  notice(page).getByRole("button", { name, exact: true });

/** Accepts one PARCELPOINT row, and opens Add Rule with a value they all match. */
async function openParcelRule(page: Page): Promise<Locator> {
  await page.goto("/review");
  const merchants = page.getByRole("region", { name: "Merchants" });
  await merchants.getByRole("button", { name: /^PARCELPOINT/ }).first().click();
  await merchants.getByLabel("Category").selectOption({ label: "Shopping" });
  await page.getByRole("button", { name: /^Accept \d+ Rows?$/ }).click();
  await noticeButton(page, "Add Rule...").click();
  const dialog = page.getByRole("dialog", { name: "Add Rule" });
  await dialog.getByLabel("Value").fill("PARCELPOINT MKTPL");
  return dialog;
}

/** Clicks the notice's button, and fails its save behind the open menu. */
async function failBehindMenu(page: Page, button: string): Promise<void> {
  const save = await holdNextSave(page);
  await noticeButton(page, button).click();
  await save.sent;
  const menu = await openMenu(page);
  await save.drop();
  await expect(page.locator('[role="status"]').filter({ hasText: NO_REPLY })).toHaveCount(1);
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(notice(page)).toContainText(NO_REPLY);
}

/**
 * Has the server's reply to Save Rule say that no rows were sorted, as it does
 * when that part fails. The rule itself is stored, and later saves are real.
 */
async function sayNoneWereSorted(page: Page): Promise<void> {
  let changed = false;
  await page.route("**/*", async (route) => {
    if (changed || route.request().method() !== "POST") return route.fallback();
    changed = true;
    const response = await route.fetch();
    const reply = await response.text();
    const ruleId = /"ruleId":"([^"]+)"/.exec(reply)?.[1];
    const body = reply
      .replace('"tone":"done"', '"tone":"error"')
      .replace(
        "Rule saved. It applies to future imports.",
        "Rule saved, but no rows were sorted. Click Sort the Rest to try again.",
      )
      .replace('"sortRest":null', `"sortRest":{"ruleId":"${ruleId}","created":true}`);
    await route.fulfill({ response, body });
  });
}

test("an undo that failed behind the menu gives way once it works", async ({ page }) => {
  const dialog = await openParcelRule(page);
  await dialog.getByRole("checkbox").check();
  await dialog.getByRole("button", { name: "Save Rule" }).click();
  await expect(notice(page)).toContainText("Rule saved.");

  await failBehindMenu(page, "Undo");
  await expect(notice(page)).toBeInViewport();
  await picture(page, "late-undo-failed-phone");

  await noticeButton(page, "Undo").click();
  await expect(notice(page)).toContainText("The rule was deleted, and");
  await expect(notice(page)).not.toContainText(NO_REPLY);
  await expect(noticeButton(page, "Undo")).toHaveCount(0);
  await picture(page, "late-undo-worked-phone");
});

test("a sort that failed behind the menu gives way once it works", async ({ page }) => {
  const dialog = await openParcelRule(page);
  await sayNoneWereSorted(page);
  await dialog.getByRole("button", { name: "Save Rule" }).click();
  await expect(notice(page)).toContainText("no rows were sorted");

  await failBehindMenu(page, "Sort the Rest");
  await noticeButton(page, "Sort the Rest").click();
  await expect(notice(page)).toHaveText(/^\d+ more rows were sorted as Shopping\./);
  await expect(noticeButton(page, "Sort the Rest")).toHaveCount(0);

  await noticeButton(page, "Undo").click();
  await expect(notice(page)).toContainText("The rule was deleted, and");
});

test("a failure behind the menu has focus once the menu closes", async ({ page }) => {
  await page.goto("/settings");
  const save = await holdNextSave(page);
  await page.getByRole("button", { name: "Delete Dining", exact: true }).click();
  await save.sent;
  const menu = await openMenu(page);
  await save.drop();
  await expect(page.locator('[role="status"]').filter({ hasText: NO_REPLY })).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();

  await expect(notice(page)).toHaveText(NO_REPLY);
  await expect(notice(page)).toBeFocused();
  await expect(notice(page)).toBeInViewport();
});
