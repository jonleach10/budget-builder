import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "./test.ts";
import { expectNoSidewaysScroll, shotName, WIDTHS } from "./widths.ts";

/**
 * AUTH-09. The login service is paused, so it takes a connection and never
 * answers: the outage that used to hang every page for about 25 seconds. If a
 * run is stopped halfway, `docker unpause` on this container puts it right.
 */
const LOGIN_CONTAINER = "supabase_auth_budget-builder-sandbox";

const MODE = process.env.SANDBOX_MODE ?? "development";
/** The app gives up at 3 seconds. Development mode also builds the page first. */
const SHOWS_WITHIN = MODE === "production" ? 5_000 : 20_000;

const OUTAGE_TEXT =
  "The login service can't be reached, so this page can't open. Try again in a few minutes.";
const SAVE_REFUSED = "The server can't be reached. Check your connection and try again.";

let paused = false;

function docker(command: "pause" | "unpause"): void {
  execFileSync("docker", [command, LOGIN_CONTAINER], { stdio: "pipe" });
  paused = command === "pause";
}

test.afterEach(() => {
  if (paused) docker("unpause");
});

/**
 * Makes the browser's session look expired, so the next request has to ask the
 * login service for a new one. The session itself stays good, and the new value
 * is as long as the old, so it fits the same cookies.
 */
async function expireSession(page: Page): Promise<void> {
  const context = page.context();
  const parts = (await context.cookies())
    .filter(({ name }) => /^sb-.+-auth-token(\.\d+)?$/.test(name))
    .sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));
  const saved = parts.map(({ value }) => value).join("");
  expect(saved, "the session is in the browser's cookies").toMatch(/^base64-/);

  const session = JSON.parse(
    Buffer.from(saved.slice("base64-".length), "base64url").toString("utf8"),
  );
  session.expires_at = Math.floor(Date.now() / 1000) - 60;
  let expired = `base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`;
  expect(expired).toHaveLength(saved.length);

  await context.addCookies(
    parts.map((cookie) => {
      const value = expired.slice(0, cookie.value.length);
      expired = expired.slice(cookie.value.length);
      return { ...cookie, value };
    }),
  );
}

async function expectOutagePage(page: Page): Promise<void> {
  await expect(
    page.getByRole("heading", { level: 1, name: "Login Unavailable" }),
  ).toBeVisible({ timeout: SHOWS_WITHIN });
  await expect(page.getByText(OUTAGE_TEXT)).toBeVisible();
  await expect(page).toHaveTitle("Login Unavailable · Budget Builder");
  // No figure and no screen: only the card.
  await expect(page.getByText(/[$€][\d,]+\.\d\d/)).toHaveCount(0);
  await expect(page.getByRole("link")).toHaveCount(0);
}

/** Only on request, for a PR's Proof. */
async function picture(page: Page, name: string): Promise<void> {
  const folder = process.env.SANDBOX_SHOT_DIR;
  if (!folder) return;
  mkdirSync(folder, { recursive: true });
  // Next's dev badge floats over the page, and it isn't part of the app.
  await page.addStyleTag({ content: "nextjs-portal { display: none; }" });
  await page.screenshot({ path: join(folder, `${name}.png`), animations: "disabled" });
}

for (const width of WIDTHS) {
  test.describe(`AUTH-09 on a ${width.name}`, () => {
    test.use({ viewport: width.viewport });

    test("a page opened during an outage says so, and Try Again opens it after", async ({
      page,
    }) => {
      await expireSession(page);
      docker("pause");

      const started = Date.now();
      const response = await page.goto("/budget");
      expect(Date.now() - started).toBeLessThan(SHOWS_WITHIN);
      expect(response?.status()).toBe(503);
      expect(response?.headers()["cache-control"]).toContain("no-store");
      await expectOutagePage(page);
      await expect(page).toHaveURL(/\/budget$/);
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("login-unavailable", width));

      // Log In can't work now either, so it says the same.
      await page.goto("/login");
      await expectOutagePage(page);

      await page.goto("/budget", { waitUntil: "networkidle" });
      docker("unpause");
      await page.getByRole("button", { name: "Try Again" }).click();
      await expect(page.getByRole("heading", { level: 1, name: "Budget" })).toBeVisible();
      await expect(page).toHaveURL(/\/budget$/);
    });

    test("a save during an outage stores nothing and keeps what was typed", async ({
      page,
    }) => {
      const typed = "Outage category";
      await page.goto("/settings", { waitUntil: "networkidle" });
      const name = page.getByRole("textbox", { name: "New Category" });
      await name.fill(typed);
      await expireSession(page);
      docker("pause");

      await page.getByRole("button", { name: "Add Category" }).click();
      await expect(page.getByText(SAVE_REFUSED).filter({ visible: true })).toHaveCount(1, {
        timeout: SHOWS_WITHIN,
      });
      await expect(name).toHaveValue(typed);
      await expect(page).toHaveURL(/\/settings$/);

      docker("unpause");
      await page.reload();
      await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
      await expect(page.getByRole("button", { name: `Move ${typed} up` })).toHaveCount(0);
    });

    test("a click in the app during an outage ends on the outage page", async ({ page }) => {
      await page.goto("/settings", { waitUntil: "networkidle" });
      await expireSession(page);
      docker("pause");

      if (width.name === "phone") {
        // The menu's helper waits for the screen, which can't open now.
        await page.getByRole("button", { name: "Toggle Sidebar" }).click();
      }
      await page.getByRole("link", { name: "Rules", exact: true }).click();
      // The page fetched ahead, the click and then the full load: up to three checks.
      await expect(
        page.getByRole("heading", { level: 1, name: "Login Unavailable" }),
      ).toBeVisible({ timeout: SHOWS_WITHIN + 10_000 });
      await expectOutagePage(page);
      await expect(page).toHaveURL(/\/rules$/);
    });
  });
}

test("PUB-02 the intro still shows during an outage, and Owner Log In says the service is out", async ({
  page,
}) => {
  await expireSession(page);
  docker("pause");

  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  await expect(page).toHaveURL(/3100\/$/);
  await expect(page.getByRole("heading", { level: 1, name: /^One budget/ })).toBeVisible();

  await page.getByRole("link", { name: "Owner Log In" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Login Unavailable" }),
  ).toBeVisible({ timeout: SHOWS_WITHIN + 10_000 });
});

test("AUTH-09 with no outage, an expired session is renewed and the page opens", async ({
  page,
}) => {
  await expireSession(page);

  const response = await page.goto("/budget");
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1, name: "Budget" })).toBeVisible();
});
