import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "./test.ts";
import { COLLECTOR_URL, type CollectedReport } from "../reportsCollector.ts";
import { openLogIn } from "../signIn.ts";
import { SECOND_USER } from "../users.ts";
import { weirdStatements } from "../weird.ts";
import { crashInTheBrowser } from "./browserCrashes.ts";
import { allowAll, refuse } from "./databaseFaults.ts";
import { pageNotice } from "./notice.ts";
import { WIDTHS } from "./widths.ts";
import { withoutTimes } from "../../features/monitoring/__fixtures__/withoutTimes.ts";

/**
 * ERR-01 to ERR-03, and ERR-09 to ERR-15: what leaves the app when something
 * crashes, or an import, a save, a screen, a backup or a log in breaks. Run with
 * --reports against a server started with it, the build has a made-up key and the
 * collector on this machine gets the reports. Run without it, the build has no key, and
 * nothing may be sent.
 */

const REPORTS = process.env.SANDBOX_REPORTS === "yes";
const MODE = process.env.SANDBOX_MODE ?? "development";

/** The app, the local Supabase and, with --reports, the collector. */
const LOCAL = ["127.0.0.1:3100", "127.0.0.1:54321", ...(REPORTS ? [new URL(COLLECTOR_URL).host] : [])];

/** Made-up private text, put where a crash could pick it up. */
const PLANTED = ["SAMPLE REWE", "Musterfrau", "12.50", "DE00123456780000001111", "sample.owner@example.com"];
const PLANTED_TEXT = PLANTED.join(" ");

/** None of these belongs in a report, whatever the crash. */
const NEVER_SENT = [...PLANTED, "SAMPLE", "month=", "view=", "sb-127", "breadcrumbs", "user_agent", "Safari"];

type Frame = { filename: string; function?: string; lineno?: number; colno?: number };
type SentEvent = {
  exception: { values: { type: string; stacktrace?: { frames: Frame[] } }[] };
  [field: string]: unknown;
};

const FIELDS = [
  "debug_meta",
  "environment",
  "event_id",
  "exception",
  "platform",
  "release",
  "sdk",
  "tags",
  "timestamp",
  "transaction",
];

/** Every address the page asks for, so a request to anywhere else shows. */
function watchHosts(page: Page): Set<string> {
  const hosts = new Set<string>();
  page.on("request", (request) => {
    const { protocol, host } = new URL(request.url());
    if (protocol.startsWith("http")) hosts.add(host);
  });
  page.on("websocket", (socket) => hosts.add(new URL(socket.url()).host));
  return hosts;
}

async function collected(): Promise<CollectedReport[]> {
  return (await fetch(`${COLLECTOR_URL}/reports`)).json() as Promise<CollectedReport[]>;
}

function eventIn({ body }: CollectedReport): SentEvent {
  const lines = body.split("\n");
  expect(lines, "a wrapper, an item header and one event").toHaveLength(3);
  expect(Object.keys(JSON.parse(lines[0])).sort()).toEqual(["event_id", "sdk", "sent_at"]);
  expect(JSON.parse(lines[1])).toEqual({ type: "event" });
  return JSON.parse(lines[2]) as SentEvent;
}

/** The reports a crash sent, each checked to hold allowed fields and no private text. */
async function reportsAfter(crash: () => Promise<void>): Promise<SentEvent[]> {
  await fetch(`${COLLECTOR_URL}/reports`, { method: "DELETE" });
  await crash();
  await expect.poll(async () => (await collected()).length).toBeGreaterThan(0);

  const reports = await collected();
  for (const report of reports) {
    const event = eventIn(report);
    expect(FIELDS).toEqual(expect.arrayContaining(Object.keys(event)));
    expect(event.environment).toBe("production");
    expect(event.sdk).toMatchObject({ name: "sentry.javascript.nextjs", settings: { infer_ip: "never" } });
    for (const text of NEVER_SENT) expect(withoutTimes(report.body), `holds ${text}`).not.toContain(text);
    expect(report.headers.referer).toBeUndefined();
    expect(report.headers.cookie).toBeUndefined();
    expect(`${report.path} ${JSON.stringify(report.headers)}`).not.toContain("month=");
  }
  return reports.map(eventIn);
}

/** Opens Budget on last month, with private text in the address. */
async function openBudget(page: Page): Promise<void> {
  const now = new Date();
  const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)).toISOString().slice(0, 7);
  await page.goto(`/budget?month=${month}&view=us&row=${encodeURIComponent(PLANTED_TEXT)}`, {
    waitUntil: "networkidle",
  });
}

/** Changing the view adds to the browser's history, which now fails, inside the app's own click. */
async function crashInAClick(page: Page): Promise<void> {
  await page.evaluate((text) => {
    console.error(text);
    window.history.pushState = () => {
      throw Object.assign(new TypeError(`Row failed: ${text}\n    at ${text}:12:50`), { row: text });
    };
  }, PLANTED_TEXT);
  await page.getByRole("link", { name: "Germany", exact: true }).click();
}

/** A save whose body arrives broken, so the server's error quotes it. */
async function crashOnTheServer(page: Page): Promise<void> {
  await page.route("**/budget*", (route) =>
    route.request().method() === "POST"
      ? route.continue({
          postData: `[${PLANTED_TEXT}]`,
          headers: { ...route.request().headers(), "content-type": "text/plain;charset=UTF-8" },
        })
      : route.fallback(),
  );
  await page.getByRole("textbox", { name: /Dining/ }).first().fill("12.50");
  const reply = page.waitForResponse((response) => response.request().method() === "POST");
  await page.getByRole("button", { name: "Save Budget" }).click();
  expect((await reply).status()).toBeGreaterThanOrEqual(400);
}

/** Opens a page that crashes. What it shows is checked in errorPages.spec.ts. */
async function openToACrash(page: Page, address: string): Promise<void> {
  await page.goto(address, { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { level: 1, name: "Something Went Wrong" })).toBeVisible();
}

/** What the browser's file picker would hand over. */
async function importFiles(page: Page, files: readonly { name: string; text: string }[]): Promise<void> {
  await page.goto("/import", { waitUntil: "networkidle" });
  await page.locator('input[type="file"]').setInputFiles(
    files.map(({ name, text }) => ({ name, mimeType: "text/csv", buffer: Buffer.from(text) })),
  );
  await page.getByRole("button", { name: "Import", exact: true }).click();
}

/** Refused because of the file, which the owner can put right. */
async function importTheWrongFile(page: Page): Promise<void> {
  await importFiles(page, [{ name: "Chase1111_not-a-statement.csv", text: "not,a,statement\n1,2,3\n" }]);
  await expect(page.getByText("isn't a format Budget Builder can read").filter({ visible: true })).toBeVisible();
}

/** Good files, and a database that refuses the one write. Nothing is stored. */
async function importWithAWriteThatFails(page: Page): Promise<void> {
  refuse("import function");
  await importFiles(page, weirdStatements(new Date().toLocaleDateString("en-CA"), ["fresh"]));
  await expect(
    page
      .getByText("The import didn't finish. Try again. Rows already stored are skipped.")
      .filter({ visible: true }),
  ).toBeVisible();
}

/** Adds a category on Settings, and waits for what the form says about it. */
async function addCategory(page: Page, name: string, said: string): Promise<void> {
  await page.getByRole("textbox", { name: "New Category" }).fill(name);
  await page.getByRole("button", { name: "Add Category" }).click();
  await expect(page.getByRole("main").getByRole("alert").filter({ hasText: said })).toBeVisible();
}

/** A new category, and a database that refuses the write. Nothing is stored. */
async function addACategoryThatFails(page: Page): Promise<void> {
  refuse("adding a category");
  await addCategory(page, "SAMPLE Pets", "The category wasn't saved. Try again.");
}

/** Back Up with one row dropped from every read of the transactions. */
async function backUpComesBackShort(page: Page): Promise<void> {
  await page.route("**/rest/v1/transactions*", async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    const response = await route.fetch();
    await route.fulfill({ response, json: ((await response.json()) as unknown[]).slice(1) });
  });
  await page.getByRole("region", { name: "Data", exact: true }).getByRole("button", { name: "Back Up" }).click();
  await expect(pageNotice(page)).toContainText(
    "The transactions table came back incomplete, so no file was made. Try the backup again.",
  );
}

async function logInWith(page: Page, email: string, password: string): Promise<void> {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log In" }).click();
}

/** This state only shows after a click, so sandbox:shot can't reach it. */
async function picture(page: Page, name: string): Promise<void> {
  const folder = process.env.SANDBOX_SHOT_DIR ?? "sandbox/.shots";
  mkdirSync(folder, { recursive: true });
  await page.screenshot({ path: join(folder, `${name}.png`), animations: "disabled" });
}

/** The one report an act sent, checked as every report is, and its body without its times. */
async function onlyReportAfter(page: Page, act: () => Promise<void>): Promise<{ event: SentEvent; body: string }> {
  await reportsAfter(act);
  // Time for a second one to arrive, if there were one.
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(3_000);
  const all = await collected();
  expect(all).toHaveLength(1);
  return { event: eventIn(all[0]), body: withoutTimes(all[0].body) };
}

test.afterEach(() => {
  allowAll();
});

for (const width of WIDTHS) {
  test.describe(`on a ${width.name}`, () => {
    test.use({ viewport: width.viewport });

    test("ERR-10 an import that breaks sends one report, and a wrong file sends none", async ({ page }) => {
      test.skip(!REPORTS, "The server has no key. ERR-03 covers that.");

      const sent = await reportsAfter(async () => {
        await importTheWrongFile(page);
        await importWithAWriteThatFails(page);
      });
      expect(sent).toHaveLength(1);
      expect(sent[0]).toMatchObject({
        platform: "node",
        transaction: "/import",
        tags: { code: "import-transactions" },
        exception: { values: [{ type: "DatabaseError" }] },
      });

      // Time for a second one to arrive, if there were one.
      await page.waitForTimeout(3_000);
      const all = await collected();
      expect(all).toHaveLength(1);
      // The files' names, and what the database said.
      for (const text of ["Chase", "DE3333", "FRESH", "permission denied", "42501"]) {
        expect(withoutTimes(all[0].body), `holds ${text}`).not.toContain(text);
      }
    });

    test("ERR-11 a save the database refuses sends one report, and a taken name sends none", async ({ page }) => {
      test.skip(!REPORTS, "The server has no key. ERR-03 covers that.");
      await page.goto("/settings", { waitUntil: "networkidle" });

      const { event, body } = await onlyReportAfter(page, async () => {
        await addCategory(page, "Groceries", "A category with this name already exists.");
        await addACategoryThatFails(page);
      });

      expect(event).toMatchObject({
        platform: "node",
        transaction: "/settings",
        tags: { code: "add-category" },
        exception: { values: [{ type: "DatabaseError" }] },
      });
      for (const text of ["Groceries", "Pets", "permission denied", "42501"]) {
        expect(body, `holds ${text}`).not.toContain(text);
      }
    });

    test("ERR-12 a screen that can't be read sends one report", async ({ page }) => {
      test.skip(!REPORTS, "The server has no key. ERR-03 covers that.");

      // Opened by its address, because hovering its link first can read it twice.
      const { event, body } = await onlyReportAfter(page, async () => {
        refuse("reading the rules");
        await page.goto("/rules", { waitUntil: "networkidle" });
        await expect(page.getByRole("main").getByRole("status")).toContainText(
          "The rules can't be loaded. Reload the page to try again.",
        );
      });

      expect(event).toMatchObject({
        platform: "node",
        transaction: "/rules",
        tags: { code: "read-rules" },
        exception: { values: [{ type: "DatabaseError" }] },
      });
      for (const text of ["permission denied", "42501"]) expect(body, `holds ${text}`).not.toContain(text);
    });

    test("ERR-13 a backup that comes back short sends one report from the browser", async ({ page }) => {
      test.skip(!REPORTS, "The server has no key. ERR-03 covers that.");
      await page.goto("/settings", { waitUntil: "networkidle" });

      const { event, body } = await onlyReportAfter(page, () => backUpComesBackShort(page));

      expect(event).toMatchObject({
        platform: "javascript",
        transaction: "/settings",
        tags: { code: "table-incomplete" },
        exception: { values: [{ type: "BackupError" }] },
      });
      // The seed's merchants, and the table's name.
      for (const text of ["Muster", "Beispiel", "transactions"]) expect(body, `holds ${text}`).not.toContain(text);
    });

    test("ERR-09 the test error sends one report, from the server", async ({ page }) => {
      test.skip(!REPORTS, "The server has no key. ERR-03 covers that.");

      const { event } = await onlyReportAfter(page, () => openToACrash(page, "/test-error"));

      expect(event).toMatchObject({
        platform: "node",
        transaction: "/test-error",
        tags: { code: "test-error" },
        exception: { values: [{ type: "TestError" }] },
      });
    });

    test("ERR-09 a layout and a screen that fail on the same read send one report", async ({ page }) => {
      test.skip(!REPORTS, "The server has no key. ERR-03 covers that.");

      const { event, body } = await onlyReportAfter(page, async () => {
        refuse("reading the settings");
        await openToACrash(page, "/budget");
      });

      expect(event).toMatchObject({
        platform: "node",
        transaction: "/budget",
        tags: { code: "read-settings" },
        exception: { values: [{ type: "DatabaseError" }] },
      });
      for (const text of ["permission denied", "42501"]) expect(body, `holds ${text}`).not.toContain(text);
    });

    for (const [what, address] of [
      ["Transactions", "/transactions"],
      ["the whole app", "/"],
    ] as const) {
      test(`ERR-09 a crash while the browser draws ${what} sends one report`, async ({ page }) => {
        test.skip(!REPORTS, "The server has no key. ERR-03 covers that.");
        await crashInTheBrowser(page, what, PLANTED_TEXT);

        const { event } = await onlyReportAfter(page, () => openToACrash(page, address));

        expect(event).toMatchObject({
          platform: "javascript",
          transaction: address,
          exception: { values: [{ type: "SyntaxError" }] },
        });
        // Where it broke, in a file the build made.
        const files = (event.exception.values[0].stacktrace?.frames ?? []).map(({ filename }) => filename);
        expect(files.some((file) => /^_next\/static\/chunks\/[\w-]+\.js$/.test(file)), files.join()).toBe(true);
      });
    }

    test("ERR-09 an address that isn't a screen sends nothing", async ({ page }) => {
      test.skip(!REPORTS, "The server has no key, so nothing can be sent.");
      await fetch(`${COLLECTOR_URL}/reports`, { method: "DELETE" });

      await page.goto("/no-such-page", { waitUntil: "networkidle" });
      await expect(page.getByRole("heading", { level: 1, name: "Page Not Found" })).toBeVisible();
      // Time for one to arrive, if there were one.
      await page.waitForTimeout(3_000);

      expect(await collected()).toEqual([]);
    });

    test.describe("logged out", () => {
      test.use({ storageState: { cookies: [], origins: [] } });

      test("ERR-14 a login service that can't be reached sends one report, and a wrong password or code sends none", async ({ page }) => {
        test.skip(!REPORTS, "The server has no key, so nothing can be sent.");
        const says = (text: string) => expect(page.getByRole("alert").filter({ hasText: text })).toBeVisible();

        const { event, body } = await onlyReportAfter(page, async () => {
          await openLogIn(page);
          await logInWith(page, SECOND_USER.email, "SAMPLE password");
          await says("The email or password is incorrect. Check them and try again.");

          // A new page, because on this one the SDK drops a report just like the last.
          await openLogIn(page);

          await page.route("**/auth/v1/token*", (route) => route.abort());
          await logInWith(page, SECOND_USER.email, SECOND_USER.password);
          await says(
            "The login service can't be reached. Check your connection and try again.",
          );
          await picture(page, `log-in-unreachable-${width.name}`);
          await page.unroute("**/auth/v1/token*");

          await logInWith(page, SECOND_USER.email, SECOND_USER.password);
          await page.waitForURL("**/login/mfa", { waitUntil: "networkidle" });
          await page.getByLabel("Code").fill("000000");
          await page.getByRole("button", { name: "Verify Code" }).click();
          await says(
            "That code is incorrect. Enter the current code from your authenticator app.",
          );
        });

        expect(event).toMatchObject({
          platform: "javascript",
          transaction: "/login",
          tags: { code: "log-in" },
          exception: { values: [{ type: "LoginError" }] },
        });
        for (const text of [SECOND_USER.email, "sandbox.invalid", SECOND_USER.password, "000000"]) {
          expect(body, `holds ${text}`).not.toContain(text);
        }
      });
    });

    test("ERR-01 a crash in the browser sends a scrubbed report", async ({ page }) => {
      test.skip(!REPORTS, "The server has no key. ERR-03 covers that.");
      const hosts = watchHosts(page);
      await openBudget(page);

      const [event] = await reportsAfter(() => crashInAClick(page));

      expect(event).toMatchObject({ platform: "javascript", transaction: "/budget" });
      const [{ type, stacktrace }] = event.exception.values;
      expect(type).toBe("TypeError");
      const files = (stacktrace?.frames ?? []).map(({ filename }) => filename);
      expect(files.some((file) => /^_next\/static\/chunks\/[\w-]+\.js$/.test(file)), files.join()).toBe(true);
      expect(LOCAL).toEqual(expect.arrayContaining([...hosts]));
      expect([...hosts]).toContain(new URL(COLLECTOR_URL).host);
    });
  });
}

/** Each time the page asks for the script with Sentry's code, `onAsked` says what happens to it. */
async function interceptSentry(page: Page, onAsked: () => Promise<"send" | "lose">): Promise<void> {
  await page.route("**/_next/static/chunks/*.js*", async (route) => {
    const response = await route.fetch();
    const isSentry = (await response.text()).includes("sentry.javascript");
    if (isSentry && (await onAsked()) === "lose") await route.abort();
    else await route.fulfill({ response });
  });
}

test("ERR-15 a crash while the app starts is reported, though Sentry's code comes later", async ({ page }) => {
  test.skip(!REPORTS, "The server has no key. ERR-03 covers that.");
  const arrival = Promise.withResolvers<void>();
  let asked = 0;
  await interceptSentry(page, async () => {
    asked += 1;
    await arrival.promise;
    return "send";
  });
  await crashInTheBrowser(page, "Transactions", PLANTED_TEXT);

  const [event, ...others] = await reportsAfter(async () => {
    // Not until the network is quiet, because the held script keeps it busy.
    await page.goto("/transactions", { waitUntil: "load" });
    await expect(page.getByRole("heading", { level: 1, name: "Something Went Wrong" })).toBeVisible();
    await expect.poll(() => asked).toBe(1);
    await page.waitForTimeout(1_000);
    expect(await collected(), "nothing is sent before Sentry's code is here").toEqual([]);
    arrival.resolve();
  });

  expect(others).toEqual([]);
  expect(event).toMatchObject({
    platform: "javascript",
    transaction: "/transactions",
    exception: { values: [{ type: "SyntaxError" }] },
  });
});

test("ERR-15 a crash is reported though Sentry's code was lost on the way at first", async ({ page }) => {
  test.skip(!REPORTS, "The server has no key. ERR-03 covers that.");
  let asked = 0;
  let online = false;
  await interceptSentry(page, async () => {
    asked += 1;
    return online ? "send" : "lose";
  });
  await openBudget(page);
  await expect.poll(() => asked).toBeGreaterThan(0);

  const [event, ...others] = await reportsAfter(async () => {
    await crashInAClick(page);
    await page.waitForTimeout(1_000);
    expect(await collected()).toEqual([]);
    online = true;
    // Within the wait before the next try, which gets longer each time.
    await expect.poll(async () => (await collected()).length, { timeout: 45_000 }).toBeGreaterThan(0);
  });

  expect(others).toEqual([]);
  expect(event).toMatchObject({
    platform: "javascript",
    transaction: "/budget",
    exception: { values: [{ type: "TypeError" }] },
  });
});

test("ERR-02 a crash on the server sends a scrubbed report", async ({ page }) => {
  test.skip(!REPORTS, "The server has no key. ERR-03 covers that.");
  await openBudget(page);

  const events = await reportsAfter(() => crashOnTheServer(page));

  const server = events.filter(({ platform }) => platform === "node");
  expect(server).toHaveLength(1);
  expect(server[0].transaction).toBe("/budget");
  const files = (server[0].exception.values[0].stacktrace?.frames ?? []).map(({ filename }) => filename);
  expect(files.every((file) => file === "other" || file.startsWith(".next/server/")), files.join()).toBe(true);
});

test("ERR-03 without a key, a crash, a broken import or a failed save sends nothing anywhere", async ({ page }) => {
  test.skip(REPORTS, "The server has a key. The other flows cover that.");
  const hosts = watchHosts(page);
  await openBudget(page);
  const crashed = page.waitForEvent("pageerror");
  await crashInAClick(page);
  await crashed;
  await openBudget(page);
  await crashOnTheServer(page);
  await openToACrash(page, "/test-error");
  await importWithAWriteThatFails(page);
  await page.goto("/settings", { waitUntil: "networkidle" });
  await addACategoryThatFails(page);
  await page.waitForLoadState("networkidle");

  expect(LOCAL).toEqual(expect.arrayContaining([...hosts]));
  // Nothing listens for reports either, so none was sent from the server to it.
  await expect(fetch(`${COLLECTOR_URL}/reports`)).rejects.toThrow();
});

test("ERR-04 a built script's source map isn't served", async ({ page }) => {
  test.skip(MODE !== "production", "The development server makes source maps for itself.");
  await page.goto("/budget");
  const scripts = await page.locator('script[src*="/_next/static/"]').evaluateAll((elements) =>
    elements.map((element) => (element as HTMLScriptElement).src),
  );

  expect(scripts.length).toBeGreaterThan(0);
  for (const script of scripts) {
    const { origin, pathname } = new URL(script);
    expect((await page.request.get(`${origin}${pathname}`)).status(), pathname).toBe(200);
    expect((await page.request.get(`${origin}${pathname}.map`)).status(), `${pathname}.map`).toBe(404);
  }
});
