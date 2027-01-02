import { type Finding, problemsOn } from "../accessibility.ts";
import { faintTokens, TOKENS } from "../colorTokens.ts";
import { faintEdge, isRoughlyBetween } from "../paint.ts";
import { openLogIn } from "../signIn.ts";
import { expectAccessible, scan } from "./accessibilityScan.ts";
import { colorsOf, glassOn, paintsOf } from "./glassColors.ts";
import { KNOWN_FAINT_COLORS, KNOWN_FAINT_EDGES } from "./knownFindings.ts";
import { addRows, monthsAgo, sql, takeRowsOut, USER } from "./ownerRows.ts";
import {
  ERROR_SCREENS,
  HALF_LOGGED_IN_SCREENS,
  LOGGED_OUT_SCREENS,
  SCREENS,
  type ScreenName,
} from "./screenList.ts";
import { expect, type Locator, test, type Page } from "./test.ts";
import { WIDTHS } from "./widths.ts";

/**
 * A11Y-01 to A11Y-03. The screens that take a flow to reach are scanned in that
 * flow: screenList.ts says which. It's not part of screens.spec.ts, because
 * GitHub opens every screen with that file before each shard, and a scan there
 * would run three times more, and stop the other shards on one fault.
 */

/** Waits for the page to go quiet, so what a screen adds after it loads is scanned too. */
async function open(page: Page, address: string): Promise<void> {
  await page.goto(address, { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  // A redirect would scan another screen under this one's name.
  await expect(page).toHaveURL(address);
}

/**
 * These open on the current month, or the last three, which hold few rows or none
 * in a month's first days. On months that are over, a scan finds the same all month.
 */
const LAST_MONTH = monthsAgo(1);
const COMPLETE_MONTHS: Partial<Record<ScreenName, string>> = {
  Overview: `/?month=${LAST_MONTH}`,
  Budget: `/budget?month=${LAST_MONTH}`,
  Accounts: `/accounts?from=${monthsAgo(4)}&to=${LAST_MONTH}`,
  Transactions: `/transactions?month=${LAST_MONTH}`,
};

const TRIP = "00000000-0000-4000-8000-00000000f201";
const TRIP_CATEGORY = "00000000-0000-4000-8000-00000000f202";
const [PLANNED, UNPLANNED] = ["00000000-0000-4000-8000-00000000f203", "00000000-0000-4000-8000-00000000f204"];

/** The seed has none. This one has a planned category, a row in it, and a row in none. */
function addTrip(): void {
  takeTripOut();
  const row = { lastFour: "2222", postedOn: `${monthsAgo(44)}-04`, category: "Dining" };
  addRows([
    { ...row, id: PLANNED, minor: -20_000, description: "SAMPLE PIER GRILL" },
    { ...row, id: UNPLANNED, minor: -4_000, description: "SAMPLE HARBOR CAFE" },
  ]);
  sql(`insert into public.trips (id, user_id, name) values ('${TRIP}', ${USER}, 'Sample Scanned Trip')`);
  sql(`insert into public.trip_categories (id, user_id, trip_id, name, planned_minor)
    values ('${TRIP_CATEGORY}', ${USER}, '${TRIP}', 'Food', 15000)`);
  sql(`update public.transactions set trip_id = '${TRIP}' where id in ('${PLANNED}', '${UNPLANNED}')`);
  sql(`update public.transactions set trip_category_id = '${TRIP_CATEGORY}' where id = '${PLANNED}'`);
}

function takeTripOut(): void {
  takeRowsOut([PLANNED, UNPLANNED]);
  sql(`delete from public.trips where id = '${TRIP}'`);
}

for (const { name: width, viewport } of WIDTHS) {
  test.describe(`on a ${width}`, () => {
    test.use({ viewport });

    for (const [name, address] of [...SCREENS, ...ERROR_SCREENS]) {
      test(`A11Y-01 ${name} has no new accessibility fault`, async ({ page }) => {
        await open(page, COMPLETE_MONTHS[name] ?? address);
        await expectAccessible(page, name);
      });
    }

    test.describe("with a trip", () => {
      test.beforeEach(addTrip);
      test.afterEach(takeTripOut);

      test("A11Y-01 Trips and a trip have no new accessibility fault", async ({ page }) => {
        await open(page, "/trips");
        await expect(page.getByRole("link", { name: "Sample Scanned Trip" }).filter({ visible: true })).toBeVisible();
        await expectAccessible(page, "Trips, With a Trip");

        await open(page, `/trips/${TRIP}`);
        await expect(page.getByText("SAMPLE PIER GRILL").filter({ visible: true }).first()).toBeVisible();
        await expectAccessible(page, "Trip");
      });
    });

    test.describe("logged out", () => {
      test.use({ storageState: { cookies: [], origins: [] } });

      for (const [name, address] of LOGGED_OUT_SCREENS) {
        test(`A11Y-01 ${name} has no new accessibility fault`, async ({ page }) => {
          await open(page, address);
          await expectAccessible(page, name);
        });
      }

      test("A11Y-01 a button that loses its name is found, and named", async ({ page }) => {
        await open(page, "/login");
        await page.getByRole("button", { name: "Log In" }).evaluate((button) => button.replaceChildren());
        const { problems } = await scan(page, "Log In");
        expect(problems).toEqual([expect.stringContaining(`Log In on a ${width}: button-name is a new fault.`)]);
      });
    });
  });
}

test.describe("half logged in", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  // One log in for both widths. It stops before a code, so it uses up none that another flow
  // needs, and comes before AUTH-05, which gives the setup user an authenticator for good.
  for (const [name, address, user] of HALF_LOGGED_IN_SCREENS) {
    test(`A11Y-01 ${name} has no new accessibility fault, on a desktop and a phone`, async ({ page }) => {
      await openLogIn(page);
      await page.getByLabel("Email").fill(user.email);
      await page.getByLabel("Password").fill(user.password);
      await page.getByRole("button", { name: "Log In" }).click();
      await page.waitForURL(`**${address}`);
      // Set Up Authenticator asks the login service for its key first. Opened again before
      // that's done, it could meet a key it didn't know of, and show an error instead.
      await expect(page.getByLabel("Code")).toBeVisible();

      for (const { viewport } of WIDTHS) {
        await page.setViewportSize(viewport);
        await open(page, address);
        await expect(page.getByLabel("Code")).toBeVisible();
        await expectAccessible(page, name);
      }
    });
  }
});

test("A11Y-02 every text, icon and focus color stands out on the darkest and the lightest glass", async ({ page }) => {
  await open(page, "/");
  const colors = await colorsOf(page, TOKENS);
  // Only a theme color can be missing, when no class uses it.
  expect(TOKENS.filter((token) => !token.startsWith("color-") && !colors.has(token))).toEqual([]);

  const { surfaces, pictured } = await glassOn(page);
  // The glass is worked out from its styles, and the picture shows that nothing was left out.
  for (const { name, seen, darkest, lightest } of pictured) {
    const text = JSON.stringify({ seen, darkest, lightest });
    expect(isRoughlyBetween(seen, darkest, lightest), `${name}: ${text}`).toBe(true);
  }

  const problems = problemsOn("The colors", faintTokens(colors, surfaces), KNOWN_FAINT_COLORS);
  expect(problems, problems.join("\n\n")).toEqual([]);
});

test("A11Y-03 the edge of each kind of control stands out from what's around it", async ({ page, context }) => {
  const faint: Finding[] = [];
  const measure = async (name: string, control: Locator) => {
    await expect(control).toBeVisible();
    faint.push(...faintEdge(name, await paintsOf(control)));
  };

  await open(page, `/budget?month=${LAST_MONTH}`);
  const amount = page.getByRole("textbox", { name: "Budget for Dining" });
  await measure("a field", amount);
  // Refused, so nothing is saved.
  await amount.fill("abc");
  await page.getByRole("button", { name: "Save Budget" }).click();
  await expect(amount).toHaveAttribute("aria-invalid", "true");
  await measure("a field with an error", amount);

  await open(page, `/transactions?month=${LAST_MONTH}`);
  await measure("a select", page.getByLabel("Type", { exact: true }));
  await open(page, `/?month=${LAST_MONTH}`);
  await measure("an outlined button", page.getByRole("button", { name: "Show Table" }));
  await measure("Log Out", page.getByRole("button", { name: "Log Out" }));

  // Only this test's browser forgets the log in.
  await context.clearCookies();
  await open(page, "/login");
  await measure("a field on Log In", page.getByLabel("Email"));

  const problems = problemsOn("The edges", faint, KNOWN_FAINT_EDGES);
  expect(problems, problems.join("\n\n")).toEqual([]);
});
