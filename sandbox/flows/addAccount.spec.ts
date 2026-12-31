import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  expect,
  test,
  watchPolicy,
  type Browser,
  type Locator,
  type Page,
} from "./test.ts";
import { openLogIn } from "../signIn.ts";
import { totpCode } from "../totp.ts";
import { readTotpSecret, SECOND_USER } from "../users.ts";
import { holdNextSave, letReplySettle } from "./heldSaves.ts";
import {
  DESKTOP,
  expectFillsWidth,
  expectNoSidewaysScroll,
  NARROWEST,
  openFromMenu,
  PHONE,
  skipUnlessTouchOnly,
  TOUCH_PHONE,
} from "./widths.ts";

/**
 * ACT-01 to ACT-07, as the second user, who starts with no settings, accounts or
 * rows, so adding accounts never changes what the owner's flows count. The tests
 * share one page and one sign-in, because a second sign-in within 30 seconds
 * would reuse the same code, and each builds on the accounts the last one added.
 * The desktop flows run first, then the same paths on a phone, which add their
 * own accounts.
 */
test.describe.configure({ mode: "serial" });

const STATEMENTS = join(process.cwd(), "features/import/__fixtures__/statements");
const CHECKING_FILE = "Chase1111_Activity_20261031.csv";

const DUPLICATE =
  "There's already a Chase checking or savings account with these last four digits. Check the digits, then try again.";

let page: Page;
/** What the security policy blocked on the shared page, sign-in included. */
let blockedOnPage: string[] = [];

async function signInAsSecondUser(browser: Browser): Promise<Page> {
  const context = await browser.newContext({
    storageState: { cookies: [], origins: [] },
  });
  blockedOnPage = await watchPolicy(context);
  const opened = await context.newPage();
  await openLogIn(opened);
  await opened.getByLabel("Email").fill(SECOND_USER.email);
  await opened.getByLabel("Password").fill(SECOND_USER.password);
  await opened.getByRole("button", { name: "Log In" }).click();

  await opened.waitForURL("**/login/mfa", { waitUntil: "networkidle" });
  await opened
    .getByLabel("Code")
    .fill(totpCode(readTotpSecret(SECOND_USER), Date.now() / 1000));
  await opened.getByRole("button", { name: "Verify Code" }).click();
  // With no countries chosen yet, the app sends a new owner to /setup.
  await opened.waitForURL(({ pathname }) => !pathname.startsWith("/login"));
  return opened;
}

/** Only on request, for a PR's Proof: some states show only after a click. */
async function picture(name: string): Promise<void> {
  const folder = process.env.SANDBOX_SHOT_DIR;
  if (!folder) return;
  mkdirSync(folder, { recursive: true });
  // Next's dev badge floats over the page, and it isn't part of the app.
  await page.addStyleTag({ content: "nextjs-portal { display: none; }" });
  await page.screenshot({ path: join(folder, `${name}.png`), animations: "disabled" });
}

function addForm(within: Page | Locator = page): Locator {
  return within.getByRole("form", { name: "Add Account" });
}

async function fillAccount(
  form: Locator,
  type: string,
  name: string,
  lastFour: string,
): Promise<void> {
  await form.getByLabel("Account Type").selectOption({ label: type });
  await form.getByLabel("Name", { exact: true }).fill(name);
  await form.getByLabel("Last Four Digits").fill(lastFour);
  await form.getByRole("button", { name: "Add Account" }).click();
}

function picker(): Locator {
  return page.getByRole("combobox", { name: "Account", exact: true });
}

async function openAddDialog(): Promise<Locator> {
  await page.getByRole("button", { name: "Add Account" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Add Account" })).toBeVisible();
  return dialog;
}

test.beforeAll(async ({ browser }) => {
  page = await signInAsSecondUser(browser);

  // Choose Your Countries comes first on a first sign-in.
  if (new URL(page.url()).pathname === "/setup") {
    await page.getByRole("radio", { name: /^US and Germany/ }).check();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.waitForURL(({ pathname }) => pathname !== "/setup");
  }
});

test.afterEach(() => {
  expect(blockedOnPage).toEqual([]);
});

test.afterAll(async () => {
  await page.context().close();
});

test("ACT-06 an owner with no accounts adds the first from Accounts", async () => {
  // The first account is added once, so the phone only looks first.
  await page.setViewportSize(PHONE);
  await page.goto("/accounts");
  await expect(page.getByRole("heading", { name: "Add Your First Account" })).toBeVisible();
  await expect(picker()).toHaveCount(0);
  await expectFillsWidth(addForm().getByRole("button", { name: "Add Account" }));
  await expectNoSidewaysScroll(page);
  await picture("act-06-first-account-phone");

  await page.setViewportSize(DESKTOP);
  await expect(page.getByRole("heading", { name: "Add Your First Account" })).toBeVisible();
  await expect(picker()).toHaveCount(0);
  await picture("act-06-first-account");

  await fillAccount(addForm(), "Chase Checking", "First Checking", "1111");

  await expect(picker()).toHaveValue(/.+/);
  await expect(picker().locator("option:checked")).toHaveText(
    "First Checking · Ending 1111",
  );
  await expect(page.getByText("No rows in First Checking")).toBeVisible();
});

test("ACT-02 first run lists the accounts so far and adds another", async () => {
  await page.goto("/setup/accounts");
  await expect(page.getByRole("heading", { name: "Add Your Accounts" })).toBeVisible();
  const list = page.getByRole("list", { name: "Your accounts" });
  await expect(list).toContainText("First Checking");
  await expect(list).toContainText("Chase Checking · Ending 1111");

  await fillAccount(addForm(), "Chase Savings", "First Savings", "4444");

  await expect(page.getByRole("status").filter({ hasText: "First Savings added." })).toBeVisible();
  await expect(list).toContainText("Chase Savings · Ending 4444");
  await expect(addForm().getByLabel("Name", { exact: true })).toHaveValue("");
  await picture("act-02-setup-accounts");

  await page.getByRole("link", { name: "Continue" }).click();
  await page.waitForURL(({ pathname }) => pathname === "/overview");
});

test("ACT-01 Add Account on Accounts adds a card and opens it", async () => {
  await page.goto("/accounts");
  const dialog = await openAddDialog();
  await expect(dialog.getByLabel("Account Type").locator("option")).toHaveText([
    "Chase Checking",
    "Chase Savings",
    "Chase Credit Card",
    "Commerzbank Girokonto",
    "Commerzbank Savings",
  ]);
  await addForm(dialog).getByLabel("Account Type").selectOption({ label: "Chase Credit Card" });
  await expect(dialog).toContainText("Chase1234_Activity");
  await picture("act-01-add-account");

  await fillAccount(addForm(dialog), "Chase Credit Card", "First Card", "2222");

  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/\/accounts\?account=/);
  await expect(picker().locator("option:checked")).toHaveText("First Card · Ending 2222");
  await expect(picker().locator("option")).toHaveCount(3);
});

test("ACT-03 Rename Account changes only the name", async () => {
  await page.getByRole("button", { name: "Rename Account" }).click();
  const dialog = page.getByRole("dialog");
  const name = dialog.getByLabel("Name", { exact: true });
  await expect(name).toHaveValue("First Card");

  await name.fill("  ");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Enter an account name.");

  await name.fill("Joint Card");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await expect(picker().locator("option:checked")).toHaveText("Joint Card · Ending 2222");

  await page.reload();
  await expect(picker().locator("option:checked")).toHaveText("Joint Card · Ending 2222");
});

test("ACT-04 an account with the same format and last four is refused", async () => {
  const dialog = await openAddDialog();

  await fillAccount(addForm(dialog), "Chase Savings", "Second Savings", "1111");

  await expect(dialog.getByRole("alert")).toHaveText(DUPLICATE);
  await picture("act-04-duplicate");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  await expect(picker().locator("option")).toHaveCount(3);
});

test("ACT-05 a statement imports once its account is added", async () => {
  const text = readFileSync(join(STATEMENTS, CHECKING_FILE));
  const files = page.locator('input[type="file"]');
  await page.goto("/import");

  // The same rows under a Chase name for an account that isn't added.
  await files.setInputFiles({
    name: "Chase9999_Activity_20261031.csv",
    mimeType: "text/csv",
    buffer: text,
  });
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await expect(page.getByRole("main").getByRole("status")).toContainText("Add the account on Accounts");
  const goToAccounts = page.getByRole("link", { name: "Go to Accounts" });
  // ACT-01 showed an account in this browser, so the link names it.
  await expect(goToAccounts).toHaveAttribute("href", /^\/accounts\?account=[0-9a-f-]{36}$/);
  await picture("act-05-unknown-account");

  await page.getByRole("button", { name: /^Remove / }).click();
  await files.setInputFiles(join(STATEMENTS, CHECKING_FILE));
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Import Finished" })).toBeVisible();

  await page.goto("/accounts");
  await picker().selectOption({ label: "First Checking · Ending 1111" });
  await expect(page.getByRole("heading", { name: "Spending by Category" })).toBeVisible();
  await expect(page.getByText("No rows in First Checking")).toHaveCount(0);
});

// The same paths on a phone, with accounts of their own, after the desktop ones.

test("ACT-01 on a phone: Add Account from the menu's Accounts adds a card and opens it", async () => {
  await page.setViewportSize(PHONE);
  await page.goto("/overview");
  await openFromMenu(page, "Accounts");
  const dialog = await openAddDialog();
  await expect(dialog.getByLabel("Account Type").locator("option")).toHaveCount(5);
  await addForm(dialog).getByLabel("Account Type").selectOption({ label: "Chase Credit Card" });
  await expectFillsWidth(dialog.getByRole("button", { name: "Add Account" }));
  await expectFillsWidth(dialog.getByRole("button", { name: "Cancel" }));
  await picture("act-01-add-account-phone");

  await fillAccount(addForm(dialog), "Chase Credit Card", "Phone Card", "5555");

  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/\/accounts\?account=/);
  await expect(picker().locator("option:checked")).toHaveText("Phone Card · Ending 5555");
  await expect(picker().locator("option")).toHaveCount(4);
  await expect(page.getByText("No rows in Phone Card")).toBeVisible();
  await expectNoSidewaysScroll(page);
});

test("ACT-03 on a phone: Rename Account changes only the name", async () => {
  await page.setViewportSize(PHONE);
  await page.getByRole("button", { name: "Rename Account" }).click();
  const dialog = page.getByRole("dialog");
  const name = dialog.getByLabel("Name", { exact: true });
  await expect(name).toHaveValue("Phone Card");
  await expectFillsWidth(dialog.getByRole("button", { name: "Save" }));
  await expectFillsWidth(dialog.getByRole("button", { name: "Cancel" }));

  await name.fill("  ");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Enter an account name.");

  await name.fill("Phone Joint Card");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await page.reload();
  await expect(picker().locator("option:checked")).toHaveText("Phone Joint Card · Ending 5555");
});

test("ACT-04 on a phone: an account with the same format and last four is refused", async () => {
  await page.setViewportSize(PHONE);
  const dialog = await openAddDialog();

  // Chase Savings from ACT-02 ends in 4444, and checking shares its format.
  await fillAccount(addForm(dialog), "Chase Checking", "Second Checking", "4444");

  await expect(dialog.getByRole("alert")).toHaveText(DUPLICATE);
  await picture("act-04-duplicate-phone");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  await expect(picker().locator("option")).toHaveCount(4);
});

test("ACT-02 on a phone: first run lists the accounts so far and adds another", async () => {
  await page.setViewportSize(PHONE);
  await page.goto("/setup/accounts");
  await expect(page.getByRole("heading", { name: "Add Your Accounts" })).toBeVisible();
  const list = page.getByRole("list", { name: "Your accounts" });
  await expect(list).toContainText("Phone Joint Card");
  await expect(list).toContainText("Chase Credit Card · Ending 5555");
  await expectFillsWidth(addForm().getByRole("button", { name: "Add Account" }));
  await expectFillsWidth(page.getByRole("link", { name: "Continue" }));

  // The next account's name, typed while this one is being added, stays.
  const name = addForm().getByLabel("Name", { exact: true });
  const save = await holdNextSave(page);
  await fillAccount(addForm(), "Chase Savings", "Phone Savings", "6666");
  await save.sent;
  await name.fill("Next Account");
  await save.send();

  await expect(page.getByRole("status").filter({ hasText: "Phone Savings added." })).toBeVisible();
  await expect(list).toContainText("Chase Savings · Ending 6666");
  await expect(name).toHaveValue("Next Account");
  await expect(addForm().getByLabel("Last Four Digits")).toHaveValue("");
  await expectNoSidewaysScroll(page);
  await picture("act-02-setup-accounts-phone");

  await page.getByRole("link", { name: "Continue" }).click();
  await page.waitForURL(({ pathname }) => pathname === "/overview");
});

test("ACT-05 in a narrow laptop window: Import takes a file at any width", async () => {
  // A phone's width, but a mouse: the window decides nothing.
  await page.setViewportSize(PHONE);
  await openFromMenu(page, "Import");
  await expect(page.getByRole("button", { name: "Choose Files" })).toBeVisible();
  await expect(page.getByText("Import Works on a Laptop")).toBeHidden();
  await expectNoSidewaysScroll(page);

  await page.setViewportSize(NARROWEST);
  await expect(page.getByRole("button", { name: "Choose Files" })).toBeVisible();
  // The file ACT-05 imported on a desktop, so its rows are only skipped.
  await page.locator('input[type="file"]').setInputFiles(join(STATEMENTS, CHECKING_FILE));
  await expect(page.getByText(CHECKING_FILE)).toBeVisible();
  await expectNoSidewaysScroll(page);
  await picture("act-05-import-narrow");

  await page.getByRole("button", { name: "Import", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Import Finished" })).toBeVisible();
  await expect(page.getByText("Imported 1 file. Nothing was overwritten.")).toBeVisible();
  await expectNoSidewaysScroll(page);
  await picture("act-05-import-narrow-finished");
});

test("ACT-07 an account added as its page is left doesn't bring the page back", async () => {
  await page.setViewportSize(DESKTOP);
  await page.goto("/budget");
  await page.getByRole("link", { name: "Accounts", exact: true }).click();
  const dialog = await openAddDialog();

  const save = await holdNextSave(page);
  await fillAccount(addForm(dialog), "Chase Credit Card", "Left Card", "7777");
  await save.sent;
  await page.goBack();
  await expect(page).toHaveURL(/\/budget$/);
  await save.send();
  await expect(page.getByRole("heading", { level: 1, name: "Budget" })).toBeVisible();
  await letReplySettle(page);
  await expect(page).toHaveURL(/\/budget$/);

  // The save had been sent, so the account is there.
  await page.goto("/accounts");
  await expect(picker().locator("option", { hasText: "Left Card · Ending 7777" })).toHaveCount(1);
});

test("ACT-05 on a touch phone: Import says it works on a laptop", async ({ browser }) => {
  // The same session in a phone, so it needs no second sign-in.
  const context = await browser.newContext({
    ...TOUCH_PHONE,
    storageState: await page.context().storageState(),
  });
  const blocked = await watchPolicy(context);
  const phone = await context.newPage();
  try {
    await phone.goto("/overview");
    await skipUnlessTouchOnly(phone);
    await openFromMenu(phone, "Import");
    await expect(phone.getByText("Import Works on a Laptop")).toBeVisible();
    await expect(phone.getByRole("button", { name: "Choose Files" })).toHaveCount(0);
    await expectNoSidewaysScroll(phone);

    await phone.getByRole("link", { name: "Go to Review Inbox" }).click();
    await phone.waitForURL(({ pathname }) => pathname === "/review");
    expect(blocked).toEqual([]);
  } finally {
    await context.close();
  }
});
