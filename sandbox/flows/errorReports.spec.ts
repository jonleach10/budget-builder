import { expect, test, type Page } from "@playwright/test";
import { COLLECTOR_URL, type CollectedReport } from "../reportsCollector.ts";
import { weirdStatements } from "../weird.ts";
import { allow, refuse } from "./databaseFaults.ts";
import { WIDTHS } from "./widths.ts";

/**
 * ERR-01 to ERR-03, and ERR-10: what leaves the app when something crashes or an
 * import breaks. Run with --reports against a server started with it, the build
 * has a made-up key and the collector on this machine gets the reports. Run
 * without it, the build has no key, and nothing may be sent.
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
    for (const text of NEVER_SENT) expect(report.body, `holds ${text}`).not.toContain(text);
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
async function crashInTheBrowser(page: Page): Promise<void> {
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

test.afterEach(() => {
  // Harmless when nothing was refused.
  allow("import function");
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
        expect(all[0].body, `holds ${text}`).not.toContain(text);
      }
    });

    test("ERR-01 a crash in the browser sends a scrubbed report", async ({ page }) => {
      test.skip(!REPORTS, "The server has no key. ERR-03 covers that.");
      const hosts = watchHosts(page);
      await openBudget(page);

      const [event] = await reportsAfter(() => crashInTheBrowser(page));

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

test("ERR-03 without a key, a crash or a broken import sends nothing anywhere", async ({ page }) => {
  test.skip(REPORTS, "The server has a key. ERR-01, ERR-02 and ERR-10 cover that.");
  const hosts = watchHosts(page);
  await openBudget(page);
  const crashed = page.waitForEvent("pageerror");
  await crashInTheBrowser(page);
  await crashed;
  await openBudget(page);
  await crashOnTheServer(page);
  await importWithAWriteThatFails(page);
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
