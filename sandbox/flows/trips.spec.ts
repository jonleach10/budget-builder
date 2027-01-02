import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { holdNextSave, letReplySettle, loseNextReply } from "./heldSaves.ts";
import { addRows, choosePayments, monthsAgo, splitRow, sql, takeRowsOut, USER } from "./ownerRows.ts";
import { expect, fillIn, test, type Locator, type Page } from "./test.ts";
import { DESKTOP, expectNoSidewaysScroll, expectTextsApart, openFromMenu, shotName, WIDTHS, type Width } from "./widths.ts";

/**
 * TRP-01 to TRP-10: the trips list and a trip's page. The rows are this file's own,
 * long before the seed's: the spec's trip, across two months and both countries, with
 * money that came back in a third month. Rows and trips go out after each test.
 */

const [FIRST, SECOND, BACK] = [monthsAgo(48), monthsAgo(47), monthsAgo(46)];

const id = (last: number) => `00000000-0000-4000-8000-00000000f0${last}`;
const [FLIGHTS, HOTEL, DINNER, TRAIN, FRIEND, LONG_HAUL] = [id(91), id(92), id(93), id(94), id(95), id(96)];
const ADDED = [FLIGHTS, HOTEL, DINNER, TRAIN, FRIEND, LONG_HAUL];

const TRIP = "Sample Coast Trip";
/** One word of 40 letters, wider than a phone in the page's heading. */
const LONG_NAME = "Sampleweekend".repeat(4).slice(0, 40);
const DINNER_NAME = "SAMPLE PIER GRILL";
const FRIEND_NAME = "SAMPLE TRAVEL FRIEND";
const NO_REPLY = "The server can't be reached. Check your connection and try again.";

const setCountries = (countries: "us-only" | "us-and-germany") =>
  sql(`update public.settings set countries = '${countries}' where user_id = ${USER}`);

/** The seed has no trips, so every one is this file's. */
function takeOut(): void {
  setCountries("us-and-germany");
  takeRowsOut(ADDED);
  sql(`delete from public.trips where user_id = ${USER}`);
}

test.beforeEach(() => {
  takeOut();
  addRows([
    { id: FLIGHTS, lastFour: "2222", postedOn: `${FIRST}-14`, minor: -60_000, description: "SAMPLE AIRLINE", category: "Entertainment" },
    { id: HOTEL, lastFour: "3333", postedOn: `${SECOND}-03`, minor: -50_000, description: "MUSTER HOTEL", category: "Housing", euro: { rate: "1.08", baseMinor: -54_000 } },
    { id: DINNER, lastFour: "2222", postedOn: `${SECOND}-04`, minor: -20_000, description: DINNER_NAME, category: "Dining" },
    { id: TRAIN, lastFour: "3333", postedOn: `${SECOND}-05`, minor: -4_000, description: "MUSTER BAHN", category: "Gas", euro: { rate: "1.10", baseMinor: -4_400 } },
    { id: FRIEND, lastFour: "4444", postedOn: `${BACK}-02`, minor: 10_000, description: FRIEND_NAME },
  ]);
  choosePayments(FRIEND, [{ payment: DINNER, amount: 10_000 }]);
});

test.afterEach(takeOut);

/** Only on request, for a PR's Proof. */
async function picture(page: Page, name: string): Promise<void> {
  const folder = process.env.SANDBOX_SHOT_DIR;
  if (!folder) return;
  mkdirSync(folder, { recursive: true });
  // Next's dev badge floats over the page, and it isn't part of the app.
  await page.addStyleTag({ content: "nextjs-portal { display: none; }" });
  await page.screenshot({ path: join(folder, `${name}.png`), animations: "disabled", fullPage: true });
}

/** Waits for the page to go quiet, because a click before React attaches is lost. */
async function open(page: Page, address: string, heading: string): Promise<void> {
  await page.goto(address, { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
  // A screen keeps its heading when its rows can't be read.
  await expect(page.getByText("can't be loaded"), address).toHaveCount(0);
}

/** Moves inside the app, so the pages it kept are the ones that show. */
async function goToScreen(page: Page, name: string, width: Width): Promise<void> {
  if (width.name === "phone") await openFromMenu(page, name);
  else await page.getByRole("link", { name, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
}

const PLANS = [
  ["Flights", 70_000],
  ["Lodging", 60_000],
  ["Food", 20_000],
] as const;

const tripId = `(select id from public.trips where user_id = ${USER} and name = '${TRIP}')`;

/** Puts a row in the trip, as a flow starts or as another tab would. */
const putIn = (row: string, category: string | null) =>
  sql(`update public.transactions set trip_id = ${tripId}, trip_category_id = ${
    category === null
      ? "null"
      : `(select id from public.trip_categories where trip_id = ${tripId} and name = '${category}')`
  } where id = '${row}'`);

/** The trip with its three categories and their plans, and no rows. */
function addTrip(): void {
  sql(`insert into public.trips (user_id, name) values (${USER}, '${TRIP}')`);
  const values = PLANS.map(
    ([name, planned], position) => `(${USER}, ${tripId}, '${name}', ${position}, ${planned})`,
  );
  sql(`insert into public.trip_categories (user_id, trip_id, name, position, planned_minor)
    values ${values.join(", ")}`);
}

function putAllIn(): void {
  putIn(FLIGHTS, "Flights");
  putIn(HOTEL, "Lodging");
  putIn(DINNER, "Food");
  putIn(TRAIN, null);
}

/** Opens the trip from the list, by its link. */
async function openTrip(page: Page): Promise<void> {
  await open(page, "/trips", "Trips");
  await page.getByRole("link", { name: TRIP }).click();
  await expect(page.getByRole("heading", { level: 1, name: TRIP })).toBeVisible();
  await expect(page.getByText("can't be loaded")).toHaveCount(0);
}

const total = (page: Page): Locator => page.getByRole("region", { name: "Trip total" });
const rows = (page: Page): Locator => page.getByRole("region", { name: "Rows by month" });
const categories = (page: Page): Locator => page.getByRole("region", { name: "Trip categories" });
// A table on a laptop and cards on a phone. The other one is hidden.
const lineOf = (inside: Locator, text: string): Locator =>
  inside.locator("tr, li").filter({ hasText: text }).filter({ visible: true });
const plannedFor = (page: Page, name: string): Locator =>
  page.getByRole("textbox", { name: `Planned for ${name}` });
const notice = (page: Page): Locator => page.getByRole("main").getByRole("status");

/** What the database holds of the trip's plan, in order. */
const storedPlans = () =>
  sql(`select string_agg(name || ' ' || coalesce(planned_minor::text, 'none'), ', ' order by position)
    from public.trip_categories where user_id = ${USER}`);

const CITY = "Sample City Trip";
/** A second trip, with no categories. */
const addCityTrip = () => sql(`insert into public.trips (user_id, name) values (${USER}, '${CITY}')`);

/** The flight is the first month's only row, whatever trip it or its parts are in. */
async function expectMonthTotal(page: Page, width: Width): Promise<void> {
  await open(page, `/budget?month=${FIRST}&view=us`, "Budget");
  const totals =
    width.name === "phone"
      ? page.getByRole("region", { name: "Totals" })
      : page.getByRole("row", { name: /^Total/ });
  await expect(totals).toContainText("$600.00");
}

/** What each of the two trips spent, by the list. */
async function expectSpent(page: Page, width: Width, coast: string, city: string): Promise<void> {
  await goToScreen(page, "Trips", width);
  const list = page.getByRole("region", { name: "Trips" });
  await expect(lineOf(list, TRIP)).toContainText(coast);
  await expect(lineOf(list, CITY)).toContainText(city);
}

for (const width of WIDTHS) {
  test.describe(`on a ${width.name}`, () => {
    test.use({ viewport: width.viewport });

    test("TRP-01 a trip across two months and both countries adds up to $1,284.00", async ({ page }) => {
      // An address with no trip is no page. Development also builds the page here, where
      // the flow waits long enough for it.
      await page.goto("/trips/00000000-0000-4000-8000-00000000f099");
      await expect(page.getByRole("heading", { level: 1, name: "Page Not Found" })).toBeVisible();
      await open(page, "/trips", "Trips");
      await expect(page.getByText("No Trips Yet")).toBeVisible();
      await picture(page, shotName("trp-01-none", width));
      await page.getByRole("button", { name: "New Trip" }).click();
      const dialog = page.getByRole("dialog", { name: "New Trip" });
      await dialog.getByLabel("Name").fill(TRIP);
      await dialog.getByRole("button", { name: "Create Trip" }).click();

      // The new trip opens, ready for its first category.
      await expect(page.getByRole("heading", { level: 1, name: TRIP })).toBeVisible();
      await expect(page.getByText("No Transactions in This Trip")).toBeVisible();
      const add = page.getByRole("form", { name: "Add trip category" });
      for (const [name, planned] of [["Flights", "700"], ["Lodging", "600.00"], ["Food", "200"]] as const) {
        await add.getByLabel("New Trip Category").fill(name);
        await fillIn(add.getByLabel("Planned Amount (optional)"), planned);
        await add.getByRole("button", { name: "Add Trip Category" }).click();
        await expect(add.getByLabel("New Trip Category")).toHaveValue("");
        await expect(lineOf(categories(page), name)).toHaveCount(1);
      }
      await expect(total(page)).toContainText("$0.00 spent, $1,500.00 left.");
      expect(storedPlans()).toBe("Flights 70000, Lodging 60000, Food 20000");

      putAllIn();
      await openTrip(page);
      await expect(total(page)).toContainText("$1,284.00 spent, $216.00 left.");
      await expect(page.getByText(/^4 rows across .+\.$/)).toBeVisible();
      const plan = page.getByRole("region", { name: "By trip category" });
      await expect(lineOf(plan, "Lodging")).toContainText("$540.00");
      await expect(lineOf(plan, "No Trip Category")).toContainText("$44.00");
      await expect(plan).toContainText("including $44.00 with no planned amount.");

      const list = rows(page);
      await expect(list.getByText("$684.00 counted").filter({ visible: true })).toHaveCount(1);
      await expect(list.getByText("$600.00 counted").filter({ visible: true })).toHaveCount(1);
      await expect(lineOf(list, "MUSTER HOTEL")).toContainText("-€500.00");
      const dinner = lineOf(list, DINNER_NAME);
      await expect(dinner).toContainText("-$200.00");
      await expect(dinner).toContainText(/Paid back \$100\.00 on .+, Sandbox Savings/);
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("trp-01-trip", width));

      await goToScreen(page, "Trips", width);
      const line = lineOf(page.getByRole("region", { name: "Trips" }), TRIP);
      await expect(line).toContainText("$1,284.00");
      await expect(line).toContainText("$216.00");
      await expect(line).toContainText("4 rows");
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("trp-01-list", width));
    });

    test("TRP-02 a trip and its categories are renamed, reordered and deleted", async ({ page }) => {
      addTrip();
      putAllIn();
      addCityTrip();
      await openTrip(page);

      await page.getByRole("button", { name: "Rename Trip" }).click();
      const rename = page.getByRole("dialog", { name: "Rename Trip" });
      await rename.getByLabel("Name").fill("sample city trip");
      await rename.getByRole("button", { name: "Save" }).click();
      await expect(rename).toContainText("A trip with this name already exists. Enter a different name.");
      await rename.getByLabel("Name").fill(LONG_NAME);
      await rename.getByRole("button", { name: "Save" }).click();
      await expect(rename).toHaveCount(0);
      await expect(page.getByRole("heading", { level: 1, name: LONG_NAME })).toBeVisible();
      await expectNoSidewaysScroll(page);

      const card = categories(page);
      await card.getByRole("button", { name: "Move Food up" }).click();
      await expect(card.getByRole("button", { name: "Move Lodging down" })).toBeDisabled();
      await expect.poll(storedPlans).toBe("Flights 70000, Food 20000, Lodging 60000");

      await lineOf(card, "Food").getByRole("button", { name: /^Rename/ }).click();
      await card.getByRole("textbox", { name: "New name for Food" }).fill("Meals");
      await card.getByRole("button", { name: "Save", exact: true }).click();
      await expect(lineOf(card, "Meals")).toHaveCount(1);
      await expect(lineOf(rows(page), DINNER_NAME)).toContainText("Meals");

      // One with a row in it asks first, and the row stays in the trip.
      await card.getByRole("button", { name: "Delete Meals" }).click();
      const question = page.getByRole("alertdialog", { name: "Delete Trip Category" });
      await expect(question).toContainText(
        `Meals: 1 transaction stays in ${LONG_NAME} under No Trip Category. Its planned amount of $200.00 is deleted.`,
      );
      expect(
        await question.evaluate((dialog) => dialog.scrollWidth - dialog.clientWidth),
        "the question scrolls sideways",
      ).toBeLessThanOrEqual(0);
      await picture(page, shotName("trp-02-delete-category", width));
      await question.getByRole("button", { name: "Delete Trip Category" }).click();
      await expect(question).toHaveCount(0);
      await expect(notice(page).filter({ hasText: "Trip category deleted." })).toBeVisible();
      await expect(lineOf(rows(page), DINNER_NAME)).toContainText("No Trip Category");
      await expect(total(page)).toContainText("$1,284.00 spent, $16.00 left.");
      await expectNoSidewaysScroll(page);

      // One with nothing in it goes at once. With only a planned amount, it asks.
      const add = page.getByRole("form", { name: "Add trip category" });
      for (const planned of ["", "50"]) {
        await add.getByLabel("New Trip Category").fill("Extras");
        await fillIn(add.getByLabel("Planned Amount (optional)"), planned);
        await add.getByRole("button", { name: "Add Trip Category" }).click();
        await expect(add.getByLabel("New Trip Category")).toHaveValue("");
        await card.getByRole("button", { name: "Delete Extras" }).click();
        if (planned !== "") {
          await expect(question).toContainText("Extras has no transactions. Its planned amount of $50.00 is deleted.");
          await question.getByRole("button", { name: "Delete Trip Category" }).click();
        }
        await expect(lineOf(card, "Extras")).toHaveCount(0);
        await expect(question).toHaveCount(0);
        await expect.poll(storedPlans).toBe("Flights 70000, Lodging 60000");
      }
    });

    test("TRP-04 US Only leaves German rows out of a trip, and says so", async ({ page }) => {
      addTrip();
      putAllIn();
      setCountries("us-only");

      await open(page, "/trips", "Trips");
      await expect(page.getByText("Rows on hidden accounts aren't in these totals.")).toBeVisible();
      await page.getByRole("link", { name: TRIP }).click();
      await expect(total(page)).toContainText("$700.00 spent, $800.00 left.");
      await expect(page.getByText("2 rows on hidden accounts aren't in the total or in Left.")).toBeVisible();
      await expect(page.getByText(/^2 rows across .+\.$/)).toBeVisible();
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("trp-04-us-only", width));

      await expect(page.locator("body")).not.toContainText(/MUSTER|Girokonto|€/);
      const reply = await page.reload({ waitUntil: "networkidle" });
      await expect(total(page)).toContainText("$700.00");
      // Development adds what the server read to its replies, for its own tools.
      if (process.env.SANDBOX_MODE === "production") {
        const sent = (await reply?.text()) ?? "";
        expect(sent).toContain(DINNER_NAME);
        for (const hidden of ["MUSTER", HOTEL]) {
          expect(sent, "the page's data").not.toContain(hidden);
        }
      }
    });

    test("TRP-05 rows that don't count are listed, and an edit elsewhere changes the trip", async ({ page }) => {
      addTrip();
      putAllIn();
      sql(`update public.transactions set type = 'personal', category_id = null where id = '${TRAIN}'`);
      // Both parts get the trip the row was in.
      splitRow(FLIGHTS, [["Seats", -45_000, "Entertainment"], ["Snack box", -15_000, null]]);
      await openTrip(page);

      // 450.00 of the flights, 540.00 and 100.00.
      await expect(total(page)).toContainText("$1,090.00 spent, $410.00 left.");
      await expect(
        page.getByText("1 row and 1 part aren't in the total. Only Spending rows with a category count."),
      ).toBeVisible();
      await expect(lineOf(rows(page), "MUSTER BAHN")).toContainText("Personal");
      await expect(lineOf(rows(page), "Snack box")).toContainText("SAMPLE AIRLINE");
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("trp-05-not-counted", width));

      // Its own Edit Row, and the total follows.
      const editRow = page.getByRole("dialog", { name: "Edit Row" });
      await page.getByRole("button", { name: "Edit MUSTER BAHN" }).click();
      await editRow.getByLabel("Type", { exact: true }).selectOption({ label: "Spending" });
      await editRow.getByLabel("Category", { exact: true }).selectOption({ label: "Gas" });
      await editRow.getByRole("button", { name: "Save Row" }).click();
      await expect(editRow).toHaveCount(0);
      await expect(total(page)).toContainText("$1,134.00 spent, $366.00 left.");

      // Then the money back is hidden on another screen, reached without a reload.
      await page.getByRole("button", { name: `Edit ${DINNER_NAME}` }).click();
      await editRow.getByRole("link", { name: /^Show in / }).click();
      await expect(page.getByRole("heading", { level: 1, name: "Transactions" })).toBeVisible();
      await page.getByRole("button", { name: `Edit ${FRIEND_NAME}` }).click();
      await editRow.getByLabel("Hide this row from totals").check();
      await editRow.getByRole("button", { name: "Save Row" }).click();
      await expect(editRow).toHaveCount(0);
      await goToScreen(page, "Trips", width);
      await expect(lineOf(page.getByRole("region", { name: "Trips" }), TRIP)).toContainText("$1,234.00");
      await page.getByRole("link", { name: TRIP }).click();
      await expect(total(page)).toContainText("$1,234.00 spent, $266.00 left.");
    });

    test("TRP-06 money back for a whole trip selects its payments in one step", async ({ page }) => {
      addTrip();
      putIn(FLIGHTS, "Flights");
      putIn(DINNER, "Food");
      choosePayments(FRIEND, []);
      await open(page, "/review?section=reimbursements", "Review Inbox");
      await page.getByRole("button", { name: new RegExp(`^Choose Payment for ${FRIEND_NAME}`) }).click();
      const dialog = page.getByRole("dialog", { name: "Choose Payment" });
      await dialog.getByRole("button", { name: "Select a Trip's Payments..." }).click();
      const step = page.getByRole("dialog", { name: "Select a Trip's Payments" });
      await expect(step.getByLabel("Trip", { exact: true })).toHaveValue(/.+/);
      await expect(step).toContainText("Every payment in the trip with something left to pay back is selected");
      await picture(page, shotName("trp-06-trip", width));
      await step.getByRole("button", { name: "Select Payments" }).click();
      await expect(step).toHaveCount(0);

      // $600.00 and $200.00 share $100.00 by what's left of each.
      await expect(dialog.getByRole("checkbox", { checked: true })).toHaveCount(2);
      await expect(dialog.getByLabel(/^Part for SAMPLE AIRLINE/)).toHaveValue("75.00");
      await expect(dialog.getByLabel(new RegExp(`^Part for ${DINNER_NAME}`))).toHaveValue("25.00");
      const selected = dialog.getByText(`2 payments in ${TRIP} are selected.`);
      await expect(selected).toBeVisible();
      await picture(page, shotName("trp-06-shared", width));
      // It's about what was just done, so the next change takes it away.
      await dialog.getByLabel("Search all payments").fill("SAMPLE");
      await expect(selected).toHaveCount(0);
      await expect(dialog.getByRole("checkbox", { checked: true })).toHaveCount(2);
      await dialog.getByRole("button", { name: "Save Payments" }).click();
      await expect(dialog).toHaveCount(0);

      await openTrip(page);
      await expect(total(page)).toContainText("$700.00 spent");
    });

    test("TRP-09 the parts of a split change their trips' totals, and not the month's", async ({ page }) => {
      addTrip();
      addCityTrip();
      const storedTrips = () =>
        sql(`select string_agg(coalesce(part.note, '-') || ' ' || coalesce(trip.name, 'none') || ' ' || coalesce(category.name, 'none'),
            ', ' order by part.position)
          from public.transaction_parts as part
          left join public.trips as trip on trip.id = part.trip_id
          left join public.trip_categories as category on category.id = part.trip_category_id
          where part.transaction_id = '${FLIGHTS}'`);
      const editRow = page.getByRole("dialog", { name: "Edit Row" });
      const form = page.getByRole("dialog", { name: /^(Split Row|Edit Split)$/ });
      const save = async () => {
        await form.getByRole("button", { name: "Save Split" }).click();
        await expect(form).toHaveCount(0);
      };
      /** From the list, through the trip's own row. */
      const editSplit = async () => {
        await page.getByRole("link", { name: TRIP }).click();
        await page.getByRole("button", { name: "Edit Seats" }).click();
        await editRow.getByRole("button", { name: "Edit Split..." }).click();
      };

      await expectMonthTotal(page, width);
      await open(page, `/transactions?month=${FIRST}`, "Transactions");
      await page.getByRole("button", { name: "Edit SAMPLE AIRLINE", exact: true }).click();
      await editRow.getByRole("button", { name: "Split...", exact: true }).click();
      await form.getByLabel("Label of part 1").fill("Seats");
      await fillIn(form.getByLabel("Amount of part 1, Seats"), "450");
      await form.getByLabel("Category of part 1, Seats").selectOption({ label: "Entertainment" });
      await form.getByLabel("Trip of part 1, Seats").selectOption({ label: TRIP });
      await form.getByLabel("Trip category of part 1, Seats").selectOption({ label: "Flights" });
      await form.getByRole("button", { name: "Add What's Left" }).click();
      // The row is in no trip, so a new part is in none.
      await expect(form.getByLabel("Trip of part 2")).toHaveValue("");
      await form.getByLabel("Category of part 2").selectOption({ label: "Entertainment" });
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("trp-09-split", width));
      await save();
      expect(storedTrips()).toBe(`Seats ${TRIP} Flights, - none none`);
      await expectSpent(page, width, "$450.00", "$0.00");

      // Another trip has other categories, so the one that was chosen goes.
      await editSplit();
      const trip = form.getByLabel("Trip of part 1, Seats");
      const category = form.getByLabel("Trip category of part 1, Seats");
      const secondTrip = form.getByLabel("Trip of part 2");
      await expect(category).toHaveValue(/.+/);
      await trip.selectOption({ label: CITY });
      await expect(category).toHaveCount(0);
      await trip.selectOption({ label: TRIP });
      await expect(category).toHaveValue("");
      // Added to the trip, on its own page, which follows at once.
      await secondTrip.selectOption({ label: TRIP });
      await save();
      expect(storedTrips()).toBe(`Seats ${TRIP} none, - ${TRIP} none`);
      await expect(total(page)).toContainText("$600.00 spent, $900.00 left.");
      await expect(lineOf(rows(page), "Seats")).toContainText("No Trip Category");
      await expectSpent(page, width, "$600.00", "$0.00");

      // Moved to the other trip.
      await editSplit();
      await secondTrip.selectOption({ label: CITY });
      await save();
      await expect(total(page)).toContainText("$450.00 spent, $1,050.00 left.");
      await expectSpent(page, width, "$450.00", "$150.00");

      // Taken out of both.
      await editSplit();
      await secondTrip.selectOption({ label: "No Trip" });
      await save();
      expect(storedTrips()).toBe(`Seats ${TRIP} none, - none none`);
      await expectSpent(page, width, "$450.00", "$0.00");
      await expectMonthTotal(page, width);
    });

    test("TRP-10 a whole row changes its trips' totals, and not the month's", async ({ page }) => {
      addTrip();
      addCityTrip();
      const dialog = page.getByRole("dialog", { name: "Edit Row" });
      const trip = dialog.getByLabel("Trip", { exact: true });
      const category = dialog.getByLabel("Trip Category", { exact: true });
      const edit = () => page.getByRole("button", { name: "Edit SAMPLE AIRLINE", exact: true }).click();
      const save = () => dialog.getByRole("button", { name: "Save Row" }).click();

      await expectMonthTotal(page, width);
      await open(page, `/transactions?month=${FIRST}`, "Transactions");
      await edit();
      await expect(category).toBeDisabled();
      await trip.selectOption({ label: TRIP });
      await category.selectOption({ label: "Flights" });
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("trp-10-trip", width));
      await save();
      await expectSpent(page, width, "$600.00", "$0.00");

      // Moved from the trip's own page, which it leaves at once.
      await page.getByRole("link", { name: TRIP }).click();
      await expect(lineOf(rows(page), "SAMPLE AIRLINE")).toContainText("Flights");
      await edit();
      await expect(category.locator("option:checked")).toHaveText("Flights");
      await trip.selectOption({ label: CITY });
      await expect(dialog).toContainText(`Saving moves this row out of ${TRIP}.`);
      await expect(dialog).toContainText("This trip has no trip categories.");
      await picture(page, shotName("trp-10-move", width));
      await save();
      await expect(dialog).toHaveCount(0);
      await expect(page.getByText("No Transactions in This Trip")).toBeVisible();
      await expectSpent(page, width, "$0.00", "$600.00");

      // Moved back by another tab while it's open here. It stays there, and the dialog says why.
      await page.getByRole("link", { name: CITY }).click();
      await edit();
      await expect(trip.locator("option:checked")).toHaveText(CITY);
      putIn(FLIGHTS, "Flights");
      await trip.selectOption({ label: "No Trip" });
      await save();
      await expect(dialog).toContainText("its trip has changed since you opened it.");
      await picture(page, shotName("trp-10-changed", width));
      await dialog.getByRole("button", { name: "Cancel" }).click();
      await expectSpent(page, width, "$600.00", "$0.00");

      // Taken out of both.
      await page.getByRole("link", { name: TRIP }).click();
      await edit();
      await trip.selectOption({ label: "No Trip" });
      await save();
      await expectSpent(page, width, "$0.00", "$0.00");
      await expectMonthTotal(page, width);
    });
  });
}

test.describe("at desktop width", () => {
  test.use({ viewport: DESKTOP });

  test("TRP-03 a trip is deleted after a question that counts right, and its rows stay", async ({ page }) => {
    addTrip();
    putIn(FLIGHTS, "Flights");
    await openTrip(page);
    // As another tab would.
    putIn(DINNER, "Food");
    await page.getByRole("button", { name: "Delete Trip" }).click();
    const question = page.getByRole("alertdialog", { name: "Delete Trip" });
    const confirm = question.getByRole("button", { name: "Delete Trip" });
    await expect(question).toContainText(`${TRIP}: 1 transaction leaves the trip and stays in the budget.`);
    await confirm.click();
    await expect(question).toContainText(
      "Nothing was deleted, because the number of transactions in this trip has changed.",
    );
    await expect(question).toContainText(`${TRIP}: 2 transactions leave the trip and stay in the budget.`);
    await picture(page, "trp-03-changed");

    // Deleted this time, but its reply is lost.
    const { lost } = await loseNextReply(page);
    await confirm.click();
    await lost;
    await expect(question.getByText(NO_REPLY)).toBeVisible();
    expect(sql(`select count(*) from public.trips where user_id = ${USER}`)).toBe("0");
    await confirm.click();
    await expect(page.getByRole("heading", { level: 1, name: "Trips" })).toBeVisible();
    await expect(page.getByText("No Trips Yet")).toBeVisible();
    expect(
      sql(`select string_agg(type || ' ' || (trip_id is null), ', ') from public.transactions where id in ('${FLIGHTS}', '${DINNER}')`),
    ).toBe("spending true, spending true");
  });

  test("TRP-07 a wrong planned amount saves none, and a lost reply is saved again", async ({ page }) => {
    addTrip();
    await openTrip(page);
    const save = page.getByRole("button", { name: "Save Planned Amounts" });
    await plannedFor(page, "Flights").fill("750");
    await plannedFor(page, "Food").fill("2oo");
    await save.click();
    await expect(notice(page).filter({ hasText: "Correct the highlighted amounts and try again." })).toBeVisible();
    await expect(page.getByText("Enter an amount such as 450.00.").filter({ visible: true })).toBeVisible();
    expect(storedPlans()).toBe("Flights 70000, Lodging 60000, Food 20000");
    await picture(page, "trp-07-wrong-amount");

    // A cleared amount is no plan, which isn't a plan of zero.
    await plannedFor(page, "Food").fill("");
    const { lost } = await loseNextReply(page);
    await save.click();
    await lost;
    await expect(notice(page).filter({ hasText: NO_REPLY })).toBeVisible();
    await expect(plannedFor(page, "Flights")).toHaveValue("750");
    await save.click();
    await expect(notice(page).filter({ hasText: "Planned amounts saved." })).toBeVisible();
    expect(storedPlans()).toBe("Flights 75000, Lodging 60000, Food none");
    await expect(total(page)).toContainText("$0.00 spent, $1,350.00 left.");

    // Adding one marks only the field that's wrong.
    const add = page.getByRole("form", { name: "Add trip category" });
    const [name, planned] = [add.getByLabel("New Trip Category"), add.getByLabel("Planned Amount (optional)")];
    const send = add.getByRole("button", { name: "Add Trip Category" });
    await name.fill("Extras");
    await planned.fill("12,5");
    await send.click();
    await expect(add).toContainText("Enter an amount such as 450.00.");
    await expect(planned).toHaveAttribute("aria-invalid", "true");
    await expect(name).toHaveAttribute("aria-invalid", "false");
    await name.fill("flights");
    await planned.fill("");
    await send.click();
    await expect(add).toContainText("A trip category with this name already exists.");
    await expect(name).toHaveAttribute("aria-invalid", "true");
    await expect(planned).toHaveAttribute("aria-invalid", "false");
  });

  test("TRP-08 a trip made as its page is left doesn't open", async ({ page }) => {
    await open(page, "/budget", "Budget");
    await page.getByRole("link", { name: "Trips", exact: true }).click();
    await page.getByRole("button", { name: "New Trip" }).click();
    const dialog = page.getByRole("dialog", { name: "New Trip" });
    await dialog.getByLabel("Name").fill(TRIP);

    const save = await holdNextSave(page);
    await dialog.getByRole("button", { name: "Create Trip" }).click();
    await save.sent;
    await page.goBack();
    await expect(page).toHaveURL(/\/budget$/);
    await save.send();
    await letReplySettle(page);
    await expect(page).toHaveURL(/\/budget$/);
    await expect(page.getByRole("heading", { level: 1, name: "Budget" })).toBeVisible();

    // The save had been sent, so the trip is there.
    await open(page, "/trips", "Trips");
    await expect(page.getByRole("link", { name: TRIP })).toHaveCount(1);
  });

  test("TRP-01 a long total and its plan stay apart at every window width", async ({ page }) => {
    addTrip();
    putAllIn();
    addRows([
      { id: LONG_HAUL, lastFour: "2222", postedOn: `${FIRST}-15`, minor: -1_180_167, description: "SAMPLE LONG HAUL", category: "Entertainment" },
    ]);
    putIn(LONG_HAUL, "Flights");
    await openTrip(page);
    await expect(total(page)).toContainText("$13,085.67 spent, $11,585.67 over.");
    await expectTextsApart(page, total(page));
    await page.setViewportSize({ width: 768, height: 800 });
    await picture(page, "trp-01-narrow");
  });
});
