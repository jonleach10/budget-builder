import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { holdNextSave, loseNextReply } from "./heldSaves.ts";
import { addRows, choosePayments, monthsAgo, splitRow, sql, takeRowsOut, USER } from "./ownerRows.ts";
import { expect, fillIn, test, type Locator, type Page } from "./test.ts";
import { DESKTOP, expectNoSidewaysScroll, shotName, WIDTHS } from "./widths.ts";

/**
 * SPL-09 to SPL-14: the owner splits a charge by hand, with what the shop's earlier
 * bills suggest, changes the split and takes it away. The three bills are this
 * file's own, a month apart and long before the seed's, and go out after each test.
 */

const [FIRST, SECOND, MONTH] = [monthsAgo(43), monthsAgo(42), monthsAgo(41)];

const FIRST_BILL = "00000000-0000-4000-8000-00000000f081";
const SECOND_BILL = "00000000-0000-4000-8000-00000000f082";
const BILL = "00000000-0000-4000-8000-00000000f083";
const FRIEND = "00000000-0000-4000-8000-00000000f084";
const TRIP = "00000000-0000-4000-8000-00000000f085";
const ADDED = [FIRST_BILL, SECOND_BILL, BILL, FRIEND];

const SHOP = "SAMPLE MEDIA STORE";
const NO_REPLY = "The server can't be reached. Check your connection and try again.";

const CLOUD = ["Cloud Storage 200 GB", -299, "Housing"] as const;
const MUSIC = ["Musicbox Family", -1_699, "Entertainment"] as const;
const NOTES = ["Paper Notes", -199, "Shopping"] as const;

/** This month's bill, not decided yet. */
const addBill = (minor: number) =>
  addRows([{ id: BILL, lastFour: "2222", postedOn: `${MONTH}-16`, minor, description: SHOP }]);

function takeOut(): void {
  takeRowsOut(ADDED);
  sql(`delete from public.trips where id = '${TRIP}'`);
}

test.beforeEach(() => {
  takeOut();
  addRows([
    { id: FIRST_BILL, lastFour: "2222", postedOn: `${FIRST}-15`, minor: -1_998, description: SHOP },
    { id: SECOND_BILL, lastFour: "2222", postedOn: `${SECOND}-14`, minor: -2_197, description: SHOP },
  ]);
  splitRow(FIRST_BILL, [CLOUD, MUSIC]);
  splitRow(SECOND_BILL, [CLOUD, MUSIC, NOTES]);
  addBill(-3_796);
});

test.afterEach(takeOut);

/** Only on request, for a PR's Proof. */
async function picture(page: Page, name: string): Promise<void> {
  const folder = process.env.SANDBOX_SHOT_DIR;
  if (!folder) return;
  mkdirSync(folder, { recursive: true });
  // Next's dev badge floats over the page, and it isn't part of the app.
  await page.addStyleTag({ content: "nextjs-portal { display: none; }" });
  await page.screenshot({ path: join(folder, `${name}.png`), animations: "disabled" });
}

/** Waits for the page to go quiet, because a click before React attaches is lost. */
async function open(page: Page, address: string, heading: string): Promise<void> {
  await page.goto(address, { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
  await expect(page.getByText("can't be loaded"), address).toHaveCount(0);
}

const openTransactions = (page: Page, month = MONTH) =>
  open(page, `/transactions?month=${month}`, "Transactions");

// By name, because the form can be open over Edit Row, and its question over it.
const form = (page: Page): Locator => page.getByRole("dialog", { name: /^(Split Row|Edit Split)$/ });
const splitButton = (page: Page): Locator =>
  page.getByRole("button", { name: new RegExp(`^Split ${SHOP}`) });
const notice = (page: Page): Locator => page.getByRole("main").getByRole("status");

/** What the database holds of a row's parts, in their order. */
const storedParts = (row = BILL) =>
  sql(`select coalesce(string_agg(coalesce(note, '-') || ' ' || amount_minor, ', ' order by position), 'none')
    from public.transaction_parts where transaction_id = '${row}'`);

/** Opens the form from the row itself, and waits for the earlier bills. */
async function openForm(page: Page): Promise<Locator> {
  await openTransactions(page);
  await splitButton(page).click();
  const dialog = form(page);
  await expect(dialog).toContainText("Filled in 2 parts from earlier bills.");
  await expect(dialog.getByText("can't be loaded")).toHaveCount(0);
  return dialog;
}

/** Counts as the design does: a button is one click, and a menu is two. Typing is none. */
function clickCounter() {
  let clicks = 0;
  return {
    async click(button: Locator) {
      clicks += 1;
      await button.click();
    },
    async choose(menu: Locator, label: string) {
      clicks += 2;
      await menu.selectOption({ label });
    },
    total: () => clicks,
  };
}

for (const width of WIDTHS) {
  test.describe(`on a ${width.name}`, () => {
    test.use({ viewport: width.viewport });

    test("SPL-09 a bill with two remembered parts is split in 8 clicks", async ({ page }) => {
      const hand = clickCounter();
      await openTransactions(page);
      await hand.click(splitButton(page));
      const dialog = form(page);
      const button = (name: string) => dialog.getByRole("button", { name, exact: true });
      const save = button("Save Split");
      // Not in the first label, which the earlier bills may fill in under the owner's hands.
      await expect(button("Add Part")).toBeFocused();

      await expect(dialog).toContainText("Filled in 2 parts from earlier bills.");
      await expect(dialog.getByText("can't be loaded")).toHaveCount(0);
      await expect(dialog.getByLabel("Label of part 1")).toHaveValue("Cloud Storage 200 GB");
      await expect(dialog.getByLabel("Amount of part 2, Musicbox Family")).toHaveValue("16.99");
      await expect(dialog.getByText(/^Suggested: on the .+ and .+ bills$/)).toHaveCount(2);
      await expect(dialog.getByText(/^Seen once: Paper Notes, \$1\.99 on /)).toBeVisible();
      await expect(dialog).toContainText("Left to split$17.98");
      await expect(save).toBeDisabled();
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("spl-09-suggested", width));

      // Each new part's label is ready to type in, without another click.
      await hand.click(button("Add Part"));
      await expect(dialog.getByLabel("Label of part 3")).toBeFocused();
      await page.keyboard.type("Language Lessons");
      await fillIn(dialog.getByLabel("Amount of part 3, Language Lessons"), "12.99");
      await hand.choose(dialog.getByLabel("Category of part 3, Language Lessons"), "Health");
      await expect(dialog).toContainText("Left to split$4.99");

      await hand.click(button("Add What's Left"));
      await expect(dialog.getByLabel("Label of part 4")).toBeFocused();
      await page.keyboard.type("Star Map");
      await expect(dialog.getByLabel("Amount of part 4, Star Map")).toHaveValue("4.99");
      await expect(dialog).toContainText("Everything is split");
      await expect(dialog).toContainText("Select a category for each part.");
      await hand.choose(dialog.getByLabel("Category of part 4, Star Map"), "Personal, not in the budget");
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("spl-09-ready", width));

      await hand.click(save);
      await expect(dialog).toHaveCount(0);
      expect(hand.total()).toBe(8);
      await expect(notice(page)).toHaveText(/^The row from .+ was split into 4 parts\.$/);
      expect(storedParts()).toBe(
        "Cloud Storage 200 GB -299, Musicbox Family -1699, Language Lessons -1299, Star Map -499",
      );
      await page.getByRole("button", { name: `Show 4 Parts of ${SHOP}` }).click();
      await expect(page.getByRole("list", { name: `Parts of ${SHOP}` }).getByRole("listitem")).toHaveText([
        /^Cloud Storage 200 GBHousing-\$2\.99$/,
        /^Musicbox FamilyEntertainment-\$16\.99$/,
        /^Language LessonsHealth-\$12\.99$/,
        /^Star MapPersonal, not in the budget-\$4\.99$/,
      ]);
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("spl-09-done", width));
    });

    test("SPL-11 a split is changed and taken away, and its parts keep their trips", async ({ page }) => {
      // TRP-09 chooses a part's trip. Here the second part's goes straight into the database.
      sql(`insert into public.trips (id, user_id, name) values ('${TRIP}', ${USER}, 'Sample Flow Trip');
        update public.transaction_parts set trip_id = '${TRIP}'
          where transaction_id = '${SECOND_BILL}' and position = 1`);
      const trips = () =>
        sql(`select string_agg(coalesce(note, '-') || ' ' || (trip_id is not null), ', ' order by position)
          from public.transaction_parts where transaction_id = '${SECOND_BILL}'`);
      await openTransactions(page, SECOND);
      await page.getByRole("button", { name: `Edit ${SHOP}`, exact: true }).click();
      const editRow = page.getByRole("dialog", { name: "Edit Row" });
      await picture(page, shotName("spl-11-edit-row", width));
      await editRow.getByRole("button", { name: "Edit Split..." }).click();
      const dialog = form(page);
      await expect(dialog).toContainText("Everything is split");
      await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
      await expect(dialog.getByLabel("Trip of part 2, Musicbox Family")).toHaveValue(TRIP);
      await expect(dialog.getByLabel("Trip of part 1, Cloud Storage 200 GB")).toHaveValue("");
      await dialog.getByLabel("Label of part 2").fill("Musicbox Duo");
      await fillIn(dialog.getByLabel("Amount of part 2, Musicbox Duo"), "14.99");
      await dialog.getByRole("button", { name: "Add What's Left" }).click();
      // The name was on another bill, so its category comes with it.
      await page.keyboard.type("Musicbox Family");
      await expect(dialog.getByLabel("Category of part 4, Musicbox Family")).toHaveValue(/.+/);
      await picture(page, shotName("spl-11-edit", width));
      await dialog.getByRole("button", { name: "Save Split" }).click();
      await expect(dialog).toHaveCount(0);
      await expect(editRow).toHaveCount(0);
      await expect(notice(page)).toHaveText(/^The split of the row from .+ was saved\.$/);
      expect(trips()).toBe(
        "Cloud Storage 200 GB false, Musicbox Duo true, Paper Notes false, Musicbox Family false",
      );

      await page.getByRole("button", { name: `Edit Split of ${SHOP}` }).click();
      await expect(dialog.getByLabel("Trip of part 2, Musicbox Duo")).toHaveValue(TRIP);
      await dialog.getByRole("button", { name: "Remove Split..." }).click();
      const question = page.getByRole("alertdialog", { name: "Remove Split" });
      await expect(question).toContainText(
        "This deletes all 4 parts, with their labels and categories. The row goes back to the Review Inbox as Spending with no category. Its parts aren't all in the same trip, so the row won't be in one.",
      );
      await picture(page, shotName("spl-11-remove", width));
      await question.getByRole("button", { name: "Remove Split" }).click();
      await expect(question).toHaveCount(0);
      await expect(dialog).toHaveCount(0);
      await expect(notice(page)).toHaveText(/^The split was removed from the row from .+\. It needs review again\.$/);
      expect(storedParts(SECOND_BILL)).toBe("none");
      expect(sql(`select type || ' ' || (category_id is null) from public.transactions where id = '${SECOND_BILL}'`)).toBe(
        "spending true",
      );
    });

    test("SPL-12 Review splits a row from its own button, and from Change for a new shop", async ({ page }) => {
      const other = "SAMPLE ODD SHOP";
      addRows([{ id: FRIEND, lastFour: "2222", postedOn: `${MONTH}-20`, minor: -2_000, description: other }]);
      await open(page, "/review", "Review Inbox");
      const group = (name: string) =>
        page.getByRole("region", { name: "Merchants" }).getByRole("button", { name: new RegExp(`^${name}`) });
      await group(SHOP).click();
      await splitButton(page).click();
      const dialog = form(page);
      await expect(dialog).toContainText("Filled in 2 parts from earlier bills.");
      await dialog.getByRole("button", { name: "Add What's Left" }).click();
      await dialog.getByLabel("Category of part 3").selectOption({ label: "Health" });
      await dialog.getByRole("button", { name: "Save Split" }).click();
      await expect(dialog).toHaveCount(0);
      await expect(notice(page)).toHaveText(/^The row from .+ was split into 3 parts\.$/);
      await expect(group(SHOP)).toHaveCount(0);

      await group(other).click();
      await expect(page.getByRole("button", { name: new RegExp(`^Split ${other}`) })).toHaveCount(0);
      await page.getByRole("button", { name: new RegExp(`^Change ${other}`) }).click();
      await page.getByRole("dialog", { name: "Edit Row" }).getByRole("button", { name: "Split..." }).click();
      await fillIn(dialog.getByLabel("Amount of part 1"), "15");
      await dialog.getByLabel("Category of part 1").selectOption({ label: "Dining" });
      await dialog.getByRole("button", { name: "Add What's Left" }).click();
      await dialog.getByLabel("Category of part 2").selectOption({ label: "Personal, not in the budget" });
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("spl-12-first-split", width));
      await dialog.getByRole("button", { name: "Save Split" }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(group(other)).toHaveCount(0);
      expect(storedParts(FRIEND)).toBe("- -1500, - -500");
    });
  });
}

test.describe("at desktop width", () => {
  test.use({ viewport: DESKTOP });

  test("SPL-10 a price rise, tax and an amount over are each settled in a click", async ({ page }) => {
    // The two remembered parts, one of them a dollar more.
    takeRowsOut([BILL]);
    addBill(-2_098);
    const dialog = await openForm(page);
    const save = dialog.getByRole("button", { name: "Save Split" });
    const music = dialog.getByLabel("Amount of part 2, Musicbox Family");

    await expect(dialog.getByRole("button", { name: "Spread What's Left" })).toBeVisible();
    await dialog.getByRole("button", { name: "Add $1.00 Here, to part 2, Musicbox Family" }).click();
    await expect(music).toHaveValue("17.99");
    await expect(save).toBeFocused();

    // "16.99" passes through "16.", which is only wrong once the owner stops there.
    const notAnAmount = dialog.getByText("Enter an amount such as 450.00.");
    await music.fill("");
    await music.pressSequentially("16.");
    await expect(dialog).toContainText("Left to split$17.99");
    await expect(notAnAmount).toHaveCount(0);
    await music.blur();
    await expect(notAnAmount).toBeVisible();
    await music.fill("16.99");
    await expect(notAnAmount).toHaveCount(0);

    // With a category missing, that's what's next.
    const category = dialog.getByLabel("Category of part 2, Musicbox Family");
    await category.selectOption({ label: "Select a category" });
    await dialog.getByRole("button", { name: "Spread What's Left" }).click();
    await expect(dialog.getByLabel("Amount of part 1, Cloud Storage 200 GB")).toHaveValue("3.14");
    await expect(music).toHaveValue("17.84");
    await expect(category).toBeFocused();
    await category.selectOption({ label: "Entertainment" });
    await expect(dialog).toContainText("Everything is split");

    await music.fill("17.85");
    await expect(dialog).toContainText("Over the charge by$0.01");
    await expect(save).toBeDisabled();
    await picture(page, "spl-10-over");
    await dialog.getByRole("button", { name: "Take $0.01 Off the Largest Part" }).click();
    await expect(music).toHaveValue("17.84");

    await dialog.getByRole("button", { name: "Add Paper Notes, $1.99" }).click();
    await expect(dialog).toContainText(
      "Paper Notes is $1.99. Remove it if it's no longer on the bill.",
    );
    await dialog.getByRole("button", { name: "Remove part 3, Paper Notes" }).click();
    await expect(dialog.getByRole("button", { name: "Add Part" })).toBeFocused();
    await save.click();
    await expect(dialog).toHaveCount(0);
    expect(storedParts()).toBe("Cloud Storage 200 GB -314, Musicbox Family -1784");
  });

  test("SPL-13 a slow or failed read of the earlier bills never stops the owner", async ({ page }) => {
    const BILLS = "**/transactions/bills?*";
    let letThrough: () => void = () => {};
    const held = new Promise<void>((done) => {
      letThrough = done;
    });
    await page.route(BILLS, async (route) => {
      await held;
      // Development asks twice, and the page gives up on the first one.
      await route.continue().catch(() => undefined);
    });
    await openTransactions(page);
    await splitButton(page).click();
    const dialog = form(page);
    // The form can't show trips yet, so it says what a save does with them.
    await expect(dialog).toContainText(
      "Looking at earlier bills from this shop... Every part gets the row's trip, if it has one.",
    );
    await dialog.getByLabel("Label of part 1").fill("Musicbox Family");
    letThrough();
    // What was typed stays, with its category from the earlier bills, and the rest is offered.
    await expect(dialog.getByRole("button", { name: "Add Cloud Storage 200 GB, $2.99" })).toBeVisible();
    await expect(dialog.getByLabel("Label of part 1")).toHaveValue("Musicbox Family");
    await expect(dialog.getByLabel("Category of part 1, Musicbox Family")).toHaveValue(/.+/);
    await dialog.getByRole("button", { name: "Cancel" }).click();

    // With only the trips missing, the bills still fill in their parts.
    await page.unroute(BILLS);
    await page.route(BILLS, async (route) => {
      const reads: object = await (await route.fetch()).json();
      await route.fulfill({ json: { ...reads, trips: null } }).catch(() => undefined);
    });
    await splitButton(page).click();
    await expect(dialog).toContainText(
      /Filled in \d parts from earlier bills\. Check before you save\. Trips can't be loaded\. Every part gets the row's trip, if it has one\./,
    );
    await picture(page, "spl-13-no-trips");
    await dialog.getByRole("button", { name: "Cancel" }).click();

    await page.unroute(BILLS);
    await page.route(BILLS, (route) => route.abort());
    await splitButton(page).click();
    await expect(dialog).toContainText(
      "Earlier bills can't be loaded, so nothing is suggested. You can still split this row by hand. Trips can't be loaded either. Every part gets the row's trip, if it has one.",
    );
    await picture(page, "spl-13-by-hand");
    await fillIn(dialog.getByLabel("Amount of part 1"), "30.00");
    await dialog.getByLabel("Category of part 1").selectOption({ label: "Shopping" });
    await dialog.getByRole("button", { name: "Add What's Left" }).click();
    await dialog.getByLabel("Category of part 2").selectOption({ label: "Health" });
    await dialog.getByRole("button", { name: "Save Split" }).click();
    await expect(dialog).toHaveCount(0);
    expect(storedParts()).toBe("- -3000, - -796");
  });

  test("SPL-13 a lost reply keeps the form, and saving again stores the split once", async ({ page }) => {
    const dialog = await openForm(page);
    await dialog.getByRole("button", { name: "Add What's Left" }).click();
    await dialog.getByLabel("Category of part 3").selectOption({ label: "Health" });
    const { lost } = await loseNextReply(page);
    await dialog.getByRole("button", { name: "Save Split" }).click();
    await lost;
    await expect(dialog.getByRole("alert").filter({ hasText: NO_REPLY })).toBeVisible();
    const once = sql(`select string_agg(id::text, ',' order by position) from public.transaction_parts where transaction_id = '${BILL}'`);
    expect(once).not.toBe("");

    await dialog.getByRole("button", { name: "Save Split" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(notice(page)).toHaveText(/was split into 3 parts\.$/);
    expect(sql(`select string_agg(id::text, ',' order by position) from public.transaction_parts where transaction_id = '${BILL}'`)).toBe(once);
  });

  test("SPL-13 an old tab can't replace a split it never showed", async ({ page }) => {
    const dialog = await openForm(page);
    await dialog.getByRole("button", { name: "Add What's Left" }).click();
    await dialog.getByLabel("Category of part 3").selectOption({ label: "Health" });
    splitRow(BILL, [["Another tab", -3_000, "Shopping"], [null, -796, null]]);

    const save = dialog.getByRole("button", { name: "Save Split" });
    const refused = dialog.getByRole("alert").filter({ hasText: "has changed since you opened it" });
    await save.click();
    await expect(refused).toBeVisible();
    await picture(page, "spl-13-changed");
    expect(storedParts()).toBe("Another tab -3000, - -796");

    // The refusal refreshed the page behind the form, which now knows the other tab's
    // split. The form still names the one it opened with.
    await expect(page.getByText("2 Parts", { exact: true })).toHaveCount(1);
    const again = await holdNextSave(page);
    await save.click();
    await again.sent;
    await again.send();
    await expect(refused).toBeVisible();
    expect(storedParts()).toBe("Another tab -3000, - -796");
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await page.getByRole("button", { name: `Edit Split of ${SHOP}` }).click();
    await expect(dialog.getByLabel("Label of part 1")).toHaveValue("Another tab");
  });

  test("SPL-14 a payment that was paid back can't be split, and Edit Row says why", async ({ page }) => {
    sql(`update public.transactions set type = 'spending' where id = '${BILL}'`);
    addRows([{ id: FRIEND, lastFour: "1111", postedOn: `${MONTH}-18`, minor: 1_000, description: "SAMPLE KIND GUEST" }]);
    choosePayments(FRIEND, [{ payment: BILL, amount: 1_000 }]);

    await openTransactions(page);
    await expect(splitButton(page)).toHaveCount(0);
    await page.getByRole("button", { name: `Edit ${SHOP}`, exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Edit Row" });
    await expect(dialog).toContainText("A reimbursement is linked to this payment, so it can't be split.");
    await expect(dialog.getByRole("button", { name: /Split/ })).toHaveCount(0);
    await picture(page, "spl-14-paid-back");
  });
});
