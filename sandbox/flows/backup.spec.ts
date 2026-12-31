import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Download, type Page, type Request } from "./test.ts";
import { strFromU8, unzipSync } from "fflate";
import Papa from "papaparse";
import {
  expectFillsWidth,
  expectNoSidewaysScroll,
  openFromMenu,
  shotName,
  WIDTHS,
  type Width,
} from "./widths.ts";

/** Every table the backup holds, each as one CSV beside data.json. */
const TABLES = [
  "accounts",
  "savings_balances",
  "categories",
  "trips",
  "trip_categories",
  "transactions",
  "reimbursement_links",
  "transaction_parts",
  "rules",
  "budget_amounts",
  "fx_rates",
  "settings",
] as const;

/** The seed has no entered balance, trip, reimbursement or split yet. */
const EMPTY_TABLES: readonly string[] = [
  "savings_balances",
  "trips",
  "trip_categories",
  "reimbursement_links",
  "transaction_parts",
];

/** The seed's merchants, US and German, so a match is bank text. */
const BANK_TEXT = /SAMPLE|Muster|Beispiel/;

type Data = {
  formatVersion: number;
  madeAt: string;
  counts: Record<string, number>;
  rows: Record<string, Record<string, unknown>[]>;
};

/** The whole page, or with `inView` only what the window shows without scrolling. */
async function picture(page: Page, name: string, inView = false): Promise<void> {
  const folder = process.env.SANDBOX_SHOT_DIR ?? "sandbox/.shots";
  mkdirSync(folder, { recursive: true });
  // Next's dev badge floats over the page, and it isn't part of the app.
  await page.addStyleTag({ content: "nextjs-portal { display: none; }" });
  await page.screenshot({
    path: join(folder, `${name}.png`),
    animations: "disabled",
    fullPage: !inView,
  });
}

/** Waits for the page to go quiet, because a click before React attaches is lost. */
async function openSettings(page: Page, width: Width): Promise<void> {
  if (width.name === "phone") {
    await page.goto("/", { waitUntil: "networkidle" });
    await openFromMenu(page, "Settings");
  } else {
    await page.goto("/settings", { waitUntil: "networkidle" });
  }
}

function dataSection(page: Page) {
  return page.getByRole("region", { name: "Data", exact: true });
}

function notice(page: Page) {
  return page.getByRole("main").getByRole("status");
}

async function filesIn(download: Download): Promise<Record<string, string>> {
  const files = unzipSync(new Uint8Array(readFileSync(await download.path())));
  return Object.fromEntries(
    Object.entries(files).map(([name, bytes]) => [name, strFromU8(bytes)]),
  );
}

/** The page can say a backup is made just before the browser announces its file. */
async function oneDownload(downloads: Download[]): Promise<void> {
  await expect.poll(() => downloads.length).toBe(1);
}

function csvRows(text: string): Record<string, string>[] {
  return Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: true }).data;
}

/** Asks the database itself how many rows a table has, as the same session. */
async function countStored(page: Page, seen: Request, table: string): Promise<number> {
  const { apikey, authorization } = await seen.allHeaders();
  const reply = await page.request.get(
    `${new URL(seen.url()).origin}/rest/v1/${table}?select=*&limit=1`,
    { headers: { apikey, authorization, prefer: "count=exact" } },
  );
  return Number((reply.headers()["content-range"] ?? "").split("/")[1]);
}

/** Moves a category on Settings, and waits until the server has stored it. */
async function moveCategory(page: Page, button: string): Promise<void> {
  const stored = page.waitForResponse((reply) => reply.request().method() === "POST");
  await page.getByRole("button", { name: button, exact: true }).click();
  await (await stored).finished();
}

// SET-06 to SET-09, at each width in turn.
for (const width of WIDTHS) {
  test.describe(`on a ${width.name}`, () => {
    test.use({ viewport: width.viewport });

    test("Back Up downloads one zip with every row, and sends nothing anywhere", async ({
      page,
    }) => {
      await openSettings(page, width);
      const button = dataSection(page).getByRole("button", { name: "Back Up" });
      await expect(button).toBeVisible();
      if (width.name === "phone") await expectFillsWidth(button);
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("set-06-ready", width));

      const downloads: Download[] = [];
      const requests: Request[] = [];
      const logged: string[] = [];
      page.on("download", (download) => downloads.push(download));
      page.on("request", (request) => requests.push(request));
      page.on("console", (message) => logged.push(message.text()));

      await button.click();
      await expect(notice(page)).toContainText(
        "Backup made. Look for the file in your downloads, then move it to a folder that isn't synced.",
      );
      // The button is at the bottom of a long page, and the message at the top.
      await expect(notice(page)).toBeInViewport({ ratio: 1 });
      await expect(notice(page)).toBeFocused();
      await expect(button).toBeEnabled();
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("set-06-done", width), true);

      await oneDownload(downloads);
      expect(downloads[0].suggestedFilename()).toMatch(
        /^budget-builder-backup-\d{4}-\d{2}-\d{2}-\d{4}-utc\.zip$/,
      );
      const files = await filesIn(downloads[0]);
      expect(Object.keys(files).sort()).toEqual(
        [...TABLES.map((table) => `${table}.csv`), "data.json"].sort(),
      );

      const data = JSON.parse(files["data.json"]) as Data;
      const reads = requests.filter((request) => request.url().includes("/rest/v1/"));
      expect(data.formatVersion).toBe(5);
      expect(Object.keys(data.rows).sort()).toEqual([...TABLES].sort());
      for (const table of TABLES) {
        const stored = await countStored(page, reads[0], table);
        if (!EMPTY_TABLES.includes(table)) expect(stored, table).toBeGreaterThan(0);
        expect(data.rows[table].length, table).toBe(stored);
        expect(data.counts[table], table).toBe(stored);
        expect(csvRows(files[`${table}.csv`]).length, table).toBe(stored);
      }

      // The label the seed gives one row, and an amount as a decimal beside its currency.
      const [labeled] = data.rows.transactions.filter(({ note }) => note === "Weekly shop");
      const shown = csvRows(files["transactions.csv"]).find(({ id }) => id === labeled.id);
      expect(shown).toMatchObject({ note: "Weekly shop", currency: "USD" });
      expect(shown?.amount).toMatch(/^-\d+\.\d{2}$/);
      expect(shown?.amount.replace(".", "").replace(/^-0*/, "-")).toBe(
        String(labeled.amount_minor),
      );

      // Every request only read, and none left this Mac or carried anything.
      expect(new Set(reads.map((read) => new URL(read.url()).pathname))).toEqual(
        new Set(TABLES.map((table) => `/rest/v1/${table}`)),
      );
      for (const request of requests) {
        if (request.url().startsWith("blob:")) continue;
        expect(new URL(request.url()).hostname).toBe("127.0.0.1");
        expect(["GET", "HEAD", "OPTIONS"], request.url()).toContain(request.method());
        expect(request.postData(), request.url()).toBeNull();
        expect(decodeURIComponent(request.url())).not.toMatch(BANK_TEXT);
      }
      expect(files["data.json"]).toMatch(BANK_TEXT);
      expect(logged.filter((text) => BANK_TEXT.test(text))).toEqual([]);
    });

    test("a table that comes back short fails the backup with no file, and trying again works", async ({
      page,
    }) => {
      await openSettings(page, width);
      const downloads: Download[] = [];
      const logged: string[] = [];
      page.on("download", (download) => downloads.push(download));
      page.on("console", (message) => logged.push(message.text()));

      // Holds the reply, to see the button while it works, then drops one row from it.
      let release = () => {};
      const held = new Promise<void>((resolve) => {
        release = resolve;
      });
      await page.route("**/rest/v1/transactions*", async (route) => {
        if (route.request().method() !== "GET") return route.fallback();
        const response = await route.fetch();
        const rows = (await response.json()) as unknown[];
        await held;
        await route.fulfill({ response, json: rows.slice(1) });
      });

      const section = dataSection(page);
      await section.getByRole("button", { name: "Back Up" }).click();
      const working = section.getByRole("button", { name: "Backing Up..." });
      await expect(working).toBeDisabled();
      await picture(page, shotName("set-07-working", width));
      release();

      await expect(notice(page)).toContainText(
        "The transactions table came back incomplete, so no file was made. Try the backup again.",
      );
      await expect(notice(page)).toBeInViewport({ ratio: 1 });
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("set-07-failed", width), true);
      expect(downloads).toHaveLength(0);
      expect(logged.filter((text) => BANK_TEXT.test(text))).toEqual([]);

      await page.unroute("**/rest/v1/transactions*");
      await section.getByRole("button", { name: "Back Up" }).click();
      await expect(notice(page)).toContainText("Backup made.");
      await oneDownload(downloads);
    });

    test("a change in another tab during a backup gives no file, and trying again holds the change", async ({
      page,
      context,
    }) => {
      const other = await context.newPage();
      await other.goto("/settings", { waitUntil: "networkidle" });
      await page.bringToFront();
      await openSettings(page, width);
      const downloads: Download[] = [];
      page.on("download", (download) => downloads.push(download));

      // Holds the backup as it starts to read categories for the second time.
      let release = () => {};
      const held = new Promise<void>((resolve) => {
        release = resolve;
      });
      let reached = () => {};
      const secondRead = new Promise<void>((resolve) => {
        reached = resolve;
      });
      let reads = 0;
      await page.route("**/rest/v1/categories*", async (route) => {
        if (route.request().method() === "GET") reads += 1;
        if (route.request().method() === "GET" && reads === 2) {
          reached();
          await held;
        }
        await route.continue();
      });

      const section = dataSection(page);
      await section.getByRole("button", { name: "Back Up" }).click();
      await secondRead;
      await moveCategory(other, "Move Groceries down");
      try {
        release();
        await expect(notice(page)).toContainText(
          "Something changed while the backup was being made, so no file was made. Try the backup again.",
        );
        await expect(notice(page)).toBeInViewport({ ratio: 1 });
        await expectNoSidewaysScroll(page);
        await picture(page, shotName("set-08-changed", width), true);
        expect(downloads).toHaveLength(0);

        await page.unroute("**/rest/v1/categories*");
        await section.getByRole("button", { name: "Back Up" }).click();
        await expect(notice(page)).toContainText("Backup made.");
        await expect(notice(page)).toBeInViewport({ ratio: 1 });
        await oneDownload(downloads);
        const data = JSON.parse((await filesIn(downloads[0]))["data.json"]) as Data;
        const positionOf = (name: string) =>
          Number(data.rows.categories.find((row) => row.name === name)?.position);
        expect(positionOf("Groceries")).toBeGreaterThan(positionOf("Dining"));
      } finally {
        // Other flows expect the seed's order.
        await moveCategory(other, "Move Groceries up");
      }
    });

    test("an app that's behind or ahead of its database gives no file, and says which", async ({
      page,
    }) => {
      await openSettings(page, width);
      const downloads: Download[] = [];
      const logged: string[] = [];
      page.on("download", (download) => downloads.push(download));
      page.on("console", (message) => logged.push(message.text()));

      // The settings row as a database one migration ahead sends it, then one behind.
      let change: (row: Record<string, unknown>) => void = (row) => {
        row.synthetic_column = "SAMPLE";
      };
      await page.route("**/rest/v1/settings*", async (route) => {
        if (route.request().method() !== "GET") return route.fallback();
        const response = await route.fetch();
        const rows = (await response.json()) as Record<string, unknown>[];
        rows.forEach(change);
        await route.fulfill({ response, json: rows });
      });

      const button = dataSection(page).getByRole("button", { name: "Back Up" });
      await button.click();
      await expect(notice(page)).toContainText(
        "The app is older than its database, so no file was made. Update the app, then try the backup again.",
      );
      await expect(notice(page)).toBeInViewport({ ratio: 1 });
      await expectNoSidewaysScroll(page);
      await picture(page, shotName("set-09-older", width), true);

      change = (row) => {
        delete row.countries;
      };
      await button.click();
      await expect(notice(page)).toContainText(
        "The app is newer than its database, so no file was made. Run the new migrations, then try the backup again.",
      );
      expect(downloads).toHaveLength(0);
      expect(logged.filter((text) => BANK_TEXT.test(text))).toEqual([]);

      await page.unroute("**/rest/v1/settings*");
      await button.click();
      await expect(notice(page)).toContainText("Backup made.");
      await oneDownload(downloads);
    });
  });
}
