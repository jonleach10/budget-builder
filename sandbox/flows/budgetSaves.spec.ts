import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { type BrowserContext, expect, type Page, test } from "./test.ts";
import { sessionFile } from "../users.ts";
import { letReplySettle } from "./heldSaves.ts";
import { expectNoSidewaysScroll, PHONE } from "./widths.ts";

/**
 * Saving and copying amounts on Budget, with a second page standing in for the
 * owner's other device. Each test has a month or a view of its own, and none changes
 * an amount that another one copies and reads, so their order doesn't matter.
 */

/** Such as "2026-10", this many months from now, in UTC as the app reads it. */
function monthKey(offset: number): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1))
    .toISOString()
    .slice(0, 7);
}

const budgetPage = (offset: number, view: "us" | "germany") =>
  `/budget?month=${monthKey(offset)}&view=${view}`;
const usBudget = (offset: number) => budgetPage(offset, "us");

const amountFor = (page: Page, category: string) =>
  page.getByRole("textbox", { name: `Budget for ${category}` });

const view = (page: Page, name: "US" | "Germany") => page.getByRole("link", { name, exact: true });

/** What Budget says while an amount from an earlier look isn't saved. */
const WAITING = "1 amount typed here earlier isn't saved yet.";

async function picture(page: Page, name: string): Promise<void> {
  const folder = process.env.SANDBOX_SHOT_DIR ?? "sandbox/.shots";
  mkdirSync(folder, { recursive: true });
  // Next's dev badge floats over rows, and it isn't part of the app.
  await page.addStyleTag({ content: "nextjs-portal { display: none; }" });
  await page.screenshot({
    path: join(folder, `${name}.png`),
    animations: "disabled",
  });
}

/** Waits for the page to go quiet, because a click before React attaches is lost. */
async function open(page: Page, address: string): Promise<void> {
  await page.goto(address, { waitUntil: "networkidle" });
}

async function save(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Save Budget" }).click();
  await expect(page.getByText("Budget saved.")).toBeVisible();
}

async function copyOnAnotherDevice(context: BrowserContext, address: string): Promise<void> {
  const other = await context.newPage();
  await open(other, address);
  await other.getByRole("button", { name: /^Copy / }).click();
  await expect(other.getByText(/^Amounts copied from /)).toBeVisible();
  await expect(amountFor(other, "Groceries")).toHaveValue("600.00");
  await other.close();
}

async function saveOnAnotherDevice(context: BrowserContext, address: string, groceries: string): Promise<void> {
  const other = await context.newPage();
  await open(other, address);
  await amountFor(other, "Groceries").fill(groceries);
  await save(other);
  await other.close();
}

/** Keeps the page's next save in the browser until the test lets it go, to arrive or to fail. */
async function holdSave(
  page: Page,
  then: "arrive" | "fail" = "arrive",
): Promise<{ sent: Promise<unknown>; letGo: () => void }> {
  let letGo = () => {};
  const released = new Promise<void>((done) => {
    letGo = done;
  });
  await page.route("**/budget?*", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    await released;
    await (then === "fail" ? route.abort() : route.continue());
  });
  const sent = page.waitForRequest((request) => request.method() === "POST");
  return { sent, letGo };
}

test("a page opened before another device copied the month keeps every copied amount", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, usBudget(1));
  await expect(amountFor(page, "Groceries")).toHaveValue("");

  await copyOnAnotherDevice(context, usBudget(1));

  await amountFor(page, "Dining").fill("100");
  await save(page);

  await page.reload();
  await expect(amountFor(page, "Dining")).toHaveValue("100.00");
  await expect(amountFor(page, "Groceries")).toHaveValue("600.00");
  await expect(amountFor(page, "Shopping")).toHaveValue("250.00");
  await expect(amountFor(page, "Gas")).toHaveValue("150.00");
  await expect(amountFor(page, "Housing")).toHaveValue("1850.00");
  // Never budgeted, so nothing was stored for it.
  await expect(amountFor(page, "Health")).toHaveValue("");
});

test("an amount typed and deleted again isn't saved over another device's", async ({
  page,
  context,
}) => {
  await open(page, usBudget(-5));
  await expect(amountFor(page, "Groceries")).toHaveValue("");

  await copyOnAnotherDevice(context, usBudget(-5));

  // Typed in the wrong field, then put back as it was.
  await amountFor(page, "Groceries").pressSequentially("1");
  await amountFor(page, "Groceries").press("Backspace");
  await amountFor(page, "Dining").fill("100");
  await amountFor(page, "Dining").press("Enter");
  // Enter is done with the field, so the notice comes into view, as after a click.
  const saved = page.getByRole("main").getByRole("status").filter({ hasText: "Budget saved." });
  await expect(saved).toBeFocused();

  // Clicked again before the reply, the same field keeps the keyboard. Enter does
  // nothing until the save before it is over, which is when the button is back.
  const ready = page.getByRole("button", { name: "Save Budget" });
  await expect(ready).toBeEnabled();
  const dining = amountFor(page, "Dining");
  const { sent, letGo } = await holdSave(page);
  await dining.fill("110");
  await dining.press("Enter");
  await sent;
  await dining.click();
  letGo();
  await expect(dining).toHaveValue("110.00");
  await expect(ready).toBeEnabled();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("100");
  await expect(dining).toHaveValue("100");
  await dining.press("Enter");
  await expect(dining).toHaveValue("100.00");

  await page.reload();
  await expect(amountFor(page, "Dining")).toHaveValue("100.00");
  await expect(amountFor(page, "Groceries")).toHaveValue("600.00");
});

test("a page opened before another device changed an amount keeps that change", async ({
  page,
  context,
}) => {
  await open(page, usBudget(-2));
  await expect(amountFor(page, "Groceries")).toHaveValue("600.00");

  const other = await context.newPage();
  await open(other, usBudget(-2));
  await amountFor(other, "Groceries").fill("700");
  await save(other);
  await other.close();

  await amountFor(page, "Dining").fill("100");
  await save(page);

  await page.reload();
  await expect(amountFor(page, "Dining")).toHaveValue("100.00");
  await expect(amountFor(page, "Groceries")).toHaveValue("700.00");
});

test("two devices changing the same amount keep the last one saved", async ({
  page,
  context,
}) => {
  await open(page, usBudget(-3));
  await expect(amountFor(page, "Groceries")).toHaveValue("600.00");

  const other = await context.newPage();
  await open(other, usBudget(-3));
  await amountFor(other, "Groceries").fill("700");
  await save(other);
  await other.close();

  await amountFor(page, "Groceries").fill("650");
  await save(page);

  await page.reload();
  await expect(amountFor(page, "Groceries")).toHaveValue("650.00");
});

test("a cleared amount is saved as 0", async ({ page }) => {
  await open(page, usBudget(-4));
  await expect(amountFor(page, "Gas")).toHaveValue("150.00");

  await amountFor(page, "Gas").fill("");
  await save(page);
  await expect(amountFor(page, "Gas")).toHaveValue("0.00");

  await page.reload();
  await expect(amountFor(page, "Gas")).toHaveValue("0.00");
  await expect(amountFor(page, "Dining")).toHaveValue("200.00");
});

test("BUD-11 an amount typed and not saved waits in its field while the owner looks elsewhere", async ({ page }) => {
  await open(page, usBudget(0));
  const groceries = amountFor(page, "Groceries");
  const before = await groceries.inputValue();
  await groceries.fill("77.50");
  const sidebar = page.getByRole("link", { name: "Transactions", exact: true });
  const budget = page.getByRole("link", { name: "Budget", exact: true });

  // Another view and another month show their own amounts.
  await page.getByRole("link", { name: "Germany" }).click();
  await expect(groceries).not.toHaveValue("77.50");
  await page.getByRole("link", { name: "US", exact: true }).click();
  await expect(groceries).toHaveValue("77.50");
  await page.getByRole("link", { name: "Previous month" }).click();
  await page.waitForURL(new RegExp(`month=${monthKey(-1)}`));
  await expect(groceries).not.toHaveValue("77.50");
  await page.getByRole("link", { name: "Next month" }).click();
  await expect(groceries).toHaveValue("77.50");

  await sidebar.click();
  await expect(page.getByRole("heading", { level: 1, name: "Transactions" })).toBeVisible();
  await budget.click();
  await expect(groceries).toHaveValue("77.50");
  await expect(page.getByText(WAITING)).toBeVisible();
  await picture(page, "budget-typed-and-back");

  // Once saved it's an amount like any other, so nothing typed is left to come back.
  await save(page);
  await expect(page.getByText(WAITING)).toHaveCount(0);
  await groceries.fill(before);
  // Typed just now, so not "earlier".
  await expect(groceries).toHaveValue(before);
  await expect(page.getByText(WAITING)).toHaveCount(0);
  await save(page);
  await sidebar.click();
  await expect(page.getByRole("heading", { level: 1, name: "Transactions" })).toBeVisible();
  await budget.click();
  await expect(groceries).toHaveValue(before);
});

test("BUD-12 a save answered while the owner looks elsewhere is done, and isn't sent again", async ({
  page,
  context,
}) => {
  await open(page, budgetPage(-2, "germany"));
  const groceries = amountFor(page, "Groceries");

  // Away when the answer comes.
  let held = await holdSave(page);
  await groceries.fill("86.5");
  await page.getByRole("button", { name: "Save Budget" }).click();
  await held.sent;
  await view(page, "US").click();
  await expect(groceries).not.toHaveValue("86.5");
  held.letGo();
  await letReplySettle(page);
  await view(page, "Germany").click();
  // As it's stored, not as it was typed.
  await expect(groceries).toHaveValue("86.50");
  await expect(page.getByText(WAITING)).toHaveCount(0);

  // Back before the answer comes.
  held = await holdSave(page);
  await groceries.fill("87.5");
  await page.getByRole("button", { name: "Save Budget" }).click();
  await held.sent;
  await view(page, "US").click();
  await expect(groceries).not.toHaveValue("87.5");
  await view(page, "Germany").click();
  await expect(groceries).toHaveValue("87.5");
  await expect(page.getByText(WAITING)).toBeVisible();
  held.letGo();
  await expect(groceries).toHaveValue("87.50");
  await expect(page.getByText(WAITING)).toHaveCount(0);

  await saveOnAnotherDevice(context, budgetPage(-2, "germany"), "90");
  await amountFor(page, "Dining").fill("101");
  await save(page);
  await page.reload();
  await expect(amountFor(page, "Dining")).toHaveValue("101.00");
  await expect(groceries).toHaveValue("90.00");
});

test("BUD-12 an amount still says it isn't saved after its save failed while the owner looked elsewhere", async ({
  page,
}) => {
  await open(page, budgetPage(-4, "germany"));
  const groceries = amountFor(page, "Groceries");
  const { sent, letGo } = await holdSave(page, "fail");
  await groceries.fill("84.5");
  await page.getByRole("button", { name: "Save Budget" }).click();
  await sent;
  await view(page, "US").click();
  await expect(groceries).not.toHaveValue("84.5");
  letGo();
  await letReplySettle(page);
  await view(page, "Germany").click();
  await expect(groceries).toHaveValue("84.5");
  await expect(page.getByText(WAITING)).toBeVisible();
  await page.unroute("**/budget?*");

  await save(page);
  await expect(groceries).toHaveValue("84.50");
  await expect(page.getByText(WAITING)).toHaveCount(0);
});

test("BUD-13 an amount typed and left gives way to one saved on another device since", async ({
  page,
  context,
}) => {
  // The app keeps a visited address for a minute, as next.config.mjs says. The arrows
  // write this month's the other way round, so coming back asks the server.
  await open(page, `/budget?view=germany&month=${monthKey(-3)}`);
  const [groceries, dining] = [amountFor(page, "Groceries"), amountFor(page, "Dining")];
  await groceries.fill("77.5");
  await dining.fill("66");
  await saveOnAnotherDevice(context, budgetPage(-3, "germany"), "700");
  await page.getByRole("link", { name: "Previous month" }).click();
  await page.waitForURL(new RegExp(`month=${monthKey(-4)}`));
  await expect(dining).not.toHaveValue("66");
  await page.getByRole("link", { name: "Next month" }).click();
  await page.waitForURL(new RegExp(`month=${monthKey(-3)}`));

  await expect(groceries).toHaveValue("700.00");
  await expect(dining).toHaveValue("66");
  const newer = page.getByText("Groceries has a newer saved amount, so the one typed for it (77.5) isn't saved.");
  await expect(newer).toBeVisible();
  await expect(page.getByText(WAITING)).toBeVisible();
  await picture(page, "budget-newer-amount");

  await save(page);
  await expect(newer).toHaveCount(0);
  await page.reload();
  await expect(groceries).toHaveValue("700.00");
  await expect(dining).toHaveValue("66.00");
});

test("BUD-14 an amount typed earlier isn't saved over one saved on another device since", async ({
  page,
  context,
}) => {
  await open(page, budgetPage(-5, "germany"));
  const [groceries, dining] = [amountFor(page, "Groceries"), amountFor(page, "Dining")];
  await groceries.fill("77.5");
  await dining.fill("66");
  await view(page, "US").click();
  await expect(groceries).not.toHaveValue("77.5");
  await saveOnAnotherDevice(context, budgetPage(-5, "germany"), "700");
  // A switch back within a minute doesn't ask the server, so the page can't know yet.
  await view(page, "Germany").click();
  await expect(groceries).toHaveValue("77.5");

  await save(page);
  await expect(groceries).toHaveValue("700.00");
  await expect(dining).toHaveValue("66.00");
  const newer = page.getByText("Groceries has a newer saved amount, so the one typed for it (77.5) isn't saved.");
  await expect(newer).toBeVisible();
  await expect(page.getByText(WAITING)).toHaveCount(0);
  await picture(page, "budget-newer-at-save");

  // Having seen the newer one, the owner can still change it.
  await groceries.fill("80");
  await save(page);
  await expect(newer).toHaveCount(0);
  await page.reload();
  await expect(groceries).toHaveValue("80.00");
  await expect(dining).toHaveValue("66.00");
});

test("amounts typed during a save stay in their fields, for the next save", async ({ page }) => {
  await open(page, usBudget(-1));
  await expect(amountFor(page, "Groceries")).toHaveValue("600.00");
  const { sent, letGo } = await holdSave(page);

  await amountFor(page, "Dining").fill("100");
  await amountFor(page, "Gas").fill("90");
  await page.getByRole("button", { name: "Save Budget" }).click();
  await sent;
  await expect(page.getByRole("button", { name: "Saving..." })).toBeVisible();
  // One field the save didn't send, and one it did, changed again since.
  await amountFor(page, "Groceries").fill("123.45");
  await amountFor(page, "Dining").fill("110");
  letGo();

  await expect(page.getByText("Budget saved.")).toBeVisible();
  await expect(amountFor(page, "Groceries")).toHaveValue("123.45");
  await expect(amountFor(page, "Dining")).toHaveValue("110");
  // Sent and left alone, so it shows the saved amount.
  await expect(amountFor(page, "Gas")).toHaveValue("90.00");
  // Budgeted is still what's stored, so the typed amounts aren't saved yet.
  await expect(page.getByRole("row", { name: /^Total/ })).toContainText("$2,890.00");
  await picture(page, "budget-typed-during-save");

  await save(page);
  await page.reload();
  await expect(amountFor(page, "Groceries")).toHaveValue("123.45");
  await expect(amountFor(page, "Dining")).toHaveValue("110.00");
  await expect(amountFor(page, "Gas")).toHaveValue("90.00");
});

test("an amount typed before a copy stays in its field, for the next save", async ({ page }) => {
  await open(page, budgetPage(1, "germany"));
  await expect(amountFor(page, "Groceries")).toHaveValue("");

  await amountFor(page, "Groceries").fill("500");
  await page.getByRole("button", { name: /^Copy / }).click();

  await expect(page.getByText(/^Amounts copied from /)).toBeVisible();
  await expect(amountFor(page, "Insurance")).toHaveValue("45.00");
  await expect(amountFor(page, "Groceries")).toHaveValue("500");
  await picture(page, "budget-typed-before-copy");

  await save(page);
  await page.reload();
  await expect(amountFor(page, "Groceries")).toHaveValue("500.00");
  await expect(amountFor(page, "Insurance")).toHaveValue("45.00");
});

test("a category deleted on another device doesn't stop the others from saving", async ({
  page,
  context,
}) => {
  const other = await context.newPage();
  await open(other, "/settings");
  await other.getByRole("textbox", { name: "New Category" }).fill("Pets");
  await other.getByRole("button", { name: "Add Category" }).click();
  await expect(other.getByRole("button", { name: "Delete Pets" })).toBeEnabled();

  await open(page, budgetPage(-1, "germany"));
  await amountFor(page, "Pets").fill("50");
  await other.getByRole("button", { name: "Delete Pets" }).click();
  await expect(other.getByText("Pets deleted.")).toBeVisible();
  await other.close();

  // The page hasn't heard of the deletion, so this save is refused.
  await amountFor(page, "Groceries").fill("123");
  await page.getByRole("button", { name: "Save Budget" }).click();
  await expect(page.getByText("The budget wasn't saved. Try again.")).toBeVisible();
  await expect(amountFor(page, "Pets")).toHaveCount(0);
  const gone = page.getByText("Pets was deleted, so the amount typed for it (50) isn't saved.");
  await expect(gone).toBeVisible();
  await expect(amountFor(page, "Groceries")).toHaveValue("123");
  await picture(page, "budget-category-deleted");
  await page.setViewportSize(PHONE);
  await expect(gone).toBeVisible();
  await expectNoSidewaysScroll(page);
  await picture(page, "budget-category-deleted-phone");

  await save(page);
  await expect(gone).toHaveCount(0);
  await page.reload();
  await expect(amountFor(page, "Groceries")).toHaveValue("123.00");
  await expect(amountFor(page, "Insurance")).toHaveValue("45.00");
});

test("a blank field emptied again during a save that fails isn't saved as 0 later", async ({
  page,
  context,
}) => {
  await open(page, usBudget(2));
  await expect(amountFor(page, "Groceries")).toHaveValue("");
  const { sent, letGo } = await holdSave(page, "fail");

  await amountFor(page, "Groceries").fill("100");
  await page.getByRole("button", { name: "Save Budget" }).click();
  await sent;
  await expect(page.getByRole("button", { name: "Saving..." })).toBeVisible();
  await amountFor(page, "Groceries").fill("");
  letGo();
  await expect(page.getByText(/^The server can't be reached\./)).toBeVisible();
  // A failure has to be seen, so it takes the keyboard from the field.
  const failed = page.getByRole("main").getByRole("status").filter({ hasText: "The server can't be reached." });
  await expect(failed).toBeFocused();
  await expect(amountFor(page, "Groceries")).toHaveValue("");
  await page.unroute("**/budget?*");

  await copyOnAnotherDevice(context, usBudget(2));

  await amountFor(page, "Dining").fill("100");
  await save(page);

  await page.reload();
  await expect(amountFor(page, "Dining")).toHaveValue("100.00");
  await expect(amountFor(page, "Groceries")).toHaveValue("600.00");
});

test("a copy on another device during a save keeps the copied and the saved amounts", async ({
  page,
  context,
}) => {
  await open(page, usBudget(-6));
  await expect(amountFor(page, "Groceries")).toHaveValue("");
  const { sent, letGo } = await holdSave(page);

  await amountFor(page, "Dining").fill("100");
  await page.getByRole("button", { name: "Save Budget" }).click();
  await sent;
  await expect(page.getByRole("button", { name: "Saving..." })).toBeVisible();
  // This page can't copy while it saves: the panel leaves once an amount shows.
  await expect(page.getByRole("button", { name: /^Copy / })).toHaveCount(0);

  await copyOnAnotherDevice(context, usBudget(-6));
  // Typed in the wrong field, then put back as it was.
  await amountFor(page, "Groceries").fill("1");
  await amountFor(page, "Groceries").fill("");
  await amountFor(page, "Shopping").fill("260");
  letGo();

  await expect(page.getByText("Budget saved.")).toBeVisible();
  await expect(amountFor(page, "Dining")).toHaveValue("100.00");
  await expect(amountFor(page, "Groceries")).toHaveValue("600.00");
  await expect(amountFor(page, "Shopping")).toHaveValue("260");

  await save(page);
  await page.reload();
  await expect(amountFor(page, "Dining")).toHaveValue("100.00");
  await expect(amountFor(page, "Groceries")).toHaveValue("600.00");
  await expect(amountFor(page, "Shopping")).toHaveValue("260.00");
});

test.describe("with US Only", () => {
  test.use({ storageState: sessionFile("us-only-owner") });

  test("a page left open keeps copied amounts, and one typed during the save", async ({
    page,
    context,
  }) => {
    await open(page, `/budget?month=${monthKey(1)}`);
    await expect(page.getByRole("navigation", { name: "Budget view" })).toHaveCount(0);
    await expect(amountFor(page, "Groceries")).toHaveValue("");
    await copyOnAnotherDevice(context, `/budget?month=${monthKey(1)}`);
    const { sent, letGo } = await holdSave(page);

    await amountFor(page, "Dining").fill("100");
    await page.getByRole("button", { name: "Save Budget" }).click();
    await sent;
    await amountFor(page, "Gas").fill("90");
    letGo();

    await expect(page.getByText("Budget saved.")).toBeVisible();
    await expect(amountFor(page, "Gas")).toHaveValue("90");
    await expect(amountFor(page, "Groceries")).toHaveValue("600.00");

    await save(page);
    await page.reload();
    await expect(amountFor(page, "Dining")).toHaveValue("100.00");
    await expect(amountFor(page, "Gas")).toHaveValue("90.00");
    await expect(amountFor(page, "Groceries")).toHaveValue("600.00");
  });
});
