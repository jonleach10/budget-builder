import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  devices,
  expect,
  test,
  type Browser,
  type BrowserContext,
  type BrowserContextOptions,
  type ElementHandle,
  type Locator,
  type Page,
  type Response,
} from "@playwright/test";
import { totpCode } from "../sandbox/totp.ts";
import { OWNER, readTotpSecret, SETUP_USER } from "../sandbox/users.ts";
import { callPaths, countCalls, pgMetrics } from "./apiLog.ts";
import { appErrors, MESSAGE_SELECTOR, readMessages } from "./appError.ts";
import {
  clickAndTime,
  interactionStages,
  type Condition,
  type Stage,
  type StageTimes,
} from "./clickTimer.ts";
import {
  apiCallsSince,
  apiLogMark,
  readQueryStats,
  resetQueryStats,
  restoreRows,
} from "./db.ts";
import { IMPORT_FILE_NAME, importFileText } from "./importFile.ts";
import type { Sample } from "./result.ts";
import {
  benchRoutes,
  CARD,
  GIROKONTO,
  READY,
  SIDEBAR,
  type BenchRoute,
  type RouteContext,
} from "./routes.ts";
import { BENCH_SESSION_FILE } from "./session.ts";
import { navigationTour } from "./tour.ts";

/**
 * The benchmark's browser half. bench/cli.ts passes its settings in BENCH_CONFIG
 * and reads the samples this appends to BENCH_RAW_FILE, one JSON line each.
 * Every time is taken inside the page with performance.now(), on animation
 * frames, so Playwright's own polling adds nothing to it.
 */

type Config = RouteContext & {
  rawFile: string;
  sections: string[];
  runs: number;
  navRuns: number;
  interactionRuns: number;
  importRuns: number;
  importSizes: number[];
  authRuns: number;
  dbRuns: number;
  shotDir: string | null;
  pgStats: boolean;
  /** The bench started the server, so this run holds each route's first hit. */
  freshServer: boolean;
};

const config = JSON.parse(process.env.BENCH_CONFIG ?? "null") as Config | null;
if (config === null) throw new Error("Run the benchmark with npm run bench.");

const DESKTOP = devices["Desktop Safari"];
const PHONE = devices["iPhone 15"];
const ROUTES = benchRoutes(config);
const SIGNED_OUT = { cookies: [], origins: [] };

const PAGE_TIMEOUT = 60_000;
const ACTION_TIMEOUT = 60_000;
const IMPORT_TIMEOUT = 600_000;
/** Lets the gateway write its log lines before they're read. */
const LOG_SETTLE_MS = 400;

function enabled(section: string): boolean {
  return config!.sections.includes(section);
}

function record(sample: Sample): void {
  appendFileSync(config!.rawFile, `${JSON.stringify(sample)}\n`);
}

function failure(error: unknown): string {
  return (error instanceof Error ? error.message : String(error)).split("\n")[0].slice(0, 300);
}

// The owner's session. Supabase rotates refresh tokens, so each context's
// cookies are carried to the next, and to the file in case a test restarts.
type StorageState = Exclude<BrowserContextOptions["storageState"], string | undefined>;
let session: StorageState | null = null;

/** Read once the sign-in project has written it, which is after this file loads. */
function currentSession(): StorageState {
  session ??= JSON.parse(readFileSync(BENCH_SESSION_FILE, "utf8")) as StorageState;
  return session;
}

async function keepSession(context: BrowserContext): Promise<void> {
  session = await context.storageState();
  writeFileSync(BENCH_SESSION_FILE, JSON.stringify(session));
}

async function newContext(
  browser: Browser,
  { signedOut = false, device = DESKTOP }: { signedOut?: boolean; device?: typeof DESKTOP } = {},
): Promise<BrowserContext> {
  return browser.newContext({
    ...device,
    baseURL: "http://127.0.0.1:3100",
    storageState: signedOut ? SIGNED_OUT : currentSession(),
  });
}

async function closeContext(context: BrowserContext, signedOut = false): Promise<void> {
  if (!signedOut) await keepSession(context);
  await context.close();
}

/** Records, on each new document, the first frame where the ready selector shows. */
async function watchReady(context: BrowserContext, selector: string): Promise<void> {
  await context.addInitScript((ready: string) => {
    const shown = (element: Element) => {
      const box = element.getBoundingClientRect();
      if (box.width === 0 && box.height === 0) return false;
      const style = getComputedStyle(element);
      return style.visibility !== "hidden" && style.display !== "none";
    };
    const tick = () => {
      const matches = document.documentElement ? document.querySelectorAll(ready) : [];
      if ([...matches].some(shown)) {
        (window as unknown as { __benchReady: number }).__benchReady = performance.now();
        return;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, selector);
}

/** The promise's value, or a rejection once `ms` have passed, so nothing can hang a run. */
function within<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Gave up after ${ms} ms.`)), ms);
  });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}

type Transfer = { bytes: number; jsBytes: number; requests: number };

/** Sums what came over the network until stop(), from the browser's own counts. */
function countTransfer(page: Page) {
  const responses: Response[] = [];
  let open = true;
  const listener = (response: Response) => {
    if (open) responses.push(response);
  };
  page.on("response", listener);

  return async (): Promise<Transfer> => {
    open = false;
    page.off("response", listener);
    let bytes = 0;
    let jsBytes = 0;
    for (const response of responses) {
      try {
        // A streamed response, such as a prefetch, may stay open, so none waits long.
        await within(response.finished(), 5_000);
        const sizes = await within(response.request().sizes(), 5_000);
        const size = sizes.responseBodySize + sizes.responseHeadersSize;
        bytes += size;
        if (response.request().resourceType() === "script") jsBytes += sizes.responseBodySize;
      } catch {
        // A response that never finished counts as nothing.
      }
    }
    return { bytes, jsBytes, requests: responses.length };
  };
}

/** Loads a route and reads its timings, all from the start of the navigation. */
function loadOnce(page: Page, route: BenchRoute): Promise<Record<string, number>> {
  return within(measureLoad(page, route), 3 * PAGE_TIMEOUT);
}

async function measureLoad(page: Page, route: BenchRoute): Promise<Record<string, number>> {
  const stop = countTransfer(page);
  const response = await page.goto(route.path, { waitUntil: "load", timeout: PAGE_TIMEOUT });
  if (response === null || response.status() !== 200) {
    throw new Error(`${route.path} answered ${response?.status() ?? "nothing"}.`);
  }
  await page.waitForFunction(
    () => (window as unknown as { __benchReady?: number }).__benchReady !== undefined,
    undefined,
    { timeout: PAGE_TIMEOUT },
  );
  const timing = await page.evaluate(() => {
    const [navigation] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
    return {
      ttfbMs: navigation.responseStart,
      dclMs: navigation.domContentLoadedEventEnd,
      loadMs: navigation.loadEventEnd,
      readyMs: (window as unknown as { __benchReady: number }).__benchReady,
    };
  });
  const transfer = await stop();
  return {
    ...timing,
    transferBytes: transfer.bytes,
    jsBytes: transfer.jsBytes,
    requests: transfer.requests,
  };
}

async function coldLoad(
  browser: Browser,
  route: BenchRoute,
): Promise<Record<string, number>> {
  const context = await newContext(browser, { signedOut: route.signedOut });
  try {
    await watchReady(context, route.ready);
    return await loadOnce(await context.newPage(), route);
  } finally {
    await closeContext(context, route.signedOut);
  }
}

// --- Timed clicks, measured in the page ---

/** Clicks the element, and returns each stage's milliseconds from the click (bench/clickTimer.ts). */
async function timeStages(
  page: Page,
  target: ElementHandle,
  stages: Stage[],
  timeout = ACTION_TIMEOUT,
): Promise<StageTimes> {
  const times = await page.evaluate(clickAndTime, [target, stages, timeout] as const);
  const missed = stages.filter(({ metric }) => !Number.isFinite(times[metric]));
  if (missed.length > 0) {
    throw new Error(`Nothing settled within ${timeout} ms: no ${missed.map(({ metric }) => metric).join(" or ")}.`);
  }
  return times;
}

/** Clicks the element, then waits for every condition, and returns the milliseconds between. */
async function timeClick(
  page: Page,
  target: ElementHandle,
  conditions: Condition[],
  timeout = ACTION_TIMEOUT,
): Promise<number> {
  const { elapsedMs } = await timeStages(page, target, [{ metric: "elapsedMs", until: conditions }], timeout);
  return elapsedMs;
}

async function handleOf(locator: Locator): Promise<ElementHandle> {
  await expect(locator).toBeVisible({ timeout: ACTION_TIMEOUT });
  const handle = await locator.elementHandle();
  if (handle === null) throw new Error("The element to click is gone.");
  return handle as ElementHandle;
}

async function openReady(page: Page, path: string, ready: string): Promise<void> {
  await page.goto(path, { timeout: PAGE_TIMEOUT });
  await expect(page.locator(ready).locator("visible=true").first()).toBeVisible({ timeout: PAGE_TIMEOUT });
}

/** The database's and the gateway's counts for whatever ran inside `work`. */
async function measureCost<T>(work: () => Promise<T>): Promise<{ result: T; metrics: Record<string, number>; detail: unknown }> {
  if (config!.pgStats) resetQueryStats();
  const mark = apiLogMark();
  const result = await work();
  await new Promise((resolve) => setTimeout(resolve, LOG_SETTLE_MS));
  const calls = apiCallsSince(mark);
  const byRole = config!.pgStats ? readQueryStats() : {};
  const counts = countCalls(calls);
  return {
    result,
    metrics: {
      ...(config!.pgStats ? pgMetrics(byRole) : {}),
      apiServerRest: counts.serverRest,
      apiServerRpc: counts.serverRpc,
      apiServerAuth: counts.serverAuth,
      apiServerOther: counts.serverOther,
      apiServerTotal: counts.serverTotal,
      apiBrowserTotal: counts.browserTotal,
    },
    detail: { byRole, paths: callPaths(calls) },
  };
}

// --- Interactions ---

type Interaction = {
  name: string;
  path: string;
  ready: string;
  /** Changes stored rows, so the snapshot is restored before each run. */
  saves: boolean;
  /** Gets the page to the moment before the click, and returns what to click. */
  prepare: (page: Page, run: number) => Promise<ElementHandle>;
  /**
   * A write that shows its result before the server answers (useOptimistic):
   * the result on screen, timed as shownMs. `settled` is then the server's
   * answer landing, as settledMs, and counts only once this has held.
   */
  shown?: Condition[];
  /** The click's end, as settledMs: for a write, something the app sets only once the server has answered. */
  settled: Condition[];
};

const budgetPath = `/budget?month=${config.month}&view=us`;
const card = config.accounts[CARD];
const girokonto = config.accounts[GIROKONTO];

const INTERACTIONS: Interaction[] = [
  {
    name: "budget-save-amount",
    path: budgetPath,
    ready: READY.budget,
    saves: true,
    prepare: async (page, run) => {
      await page.getByLabel("Budget for Groceries").locator("visible=true").fill(`${600 + run}.00`);
      return handleOf(page.locator('button[type="submit"][form]'));
    },
    // The total budgeted takes the typed amount at once; the notice waits for the server.
    shown: [{ changed: `${READY.budget} tfoot` }],
    settled: [{ visible: '[role="status"]' }],
  },
  {
    name: "transaction-recategorize",
    path: `/transactions?month=${config.lastMonth}`,
    ready: READY.transactions,
    saves: true,
    prepare: async (page) => {
      const row = page.getByRole("row").filter({ hasText: "SAMPLE TAQUERIA" }).first();
      await row.getByRole("button", { name: /^Edit / }).click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      await dialog.getByLabel("Category").selectOption({ label: "Dining" });
      // A dialog counts as visible while it's still fading in.
      await page.waitForTimeout(300);
      return handleOf(dialog.getByRole("button", { name: "Save Row" }));
    },
    // The row behind the dialog shows Dining at once; the dialog stays open until the server answers.
    shown: [{ visible: `${READY.transactions} tbody tr`, text: ["SAMPLE TAQUERIA", "Dining"] }],
    settled: [{ hidden: '[role="dialog"]' }],
  },
  {
    name: "rule-add",
    path: "/rules",
    ready: READY.rules,
    saves: true,
    prepare: async (page) => {
      await page.getByRole("button", { name: "Add Rule", exact: true }).first().click();
      const dialog = page.getByRole("dialog", { name: "Add Rule" });
      await dialog.getByLabel("Value").fill("SAMPLE DELI");
      await dialog.getByLabel("Type").selectOption("spending");
      await dialog.getByLabel("Category").selectOption({ label: "Dining" });
      await page.waitForTimeout(300);
      return handleOf(dialog.getByRole("button", { name: "Save Rule" }));
    },
    // The rule's row shows behind the dialog at once; the dialog closes once the server answers.
    shown: [{ visible: READY.rules, text: "SAMPLE DELI" }],
    settled: [{ hidden: '[role="dialog"]' }, { visible: READY.rules, text: "SAMPLE DELI" }],
  },
  {
    name: "review-accept-group",
    path: "/review",
    ready: READY.review,
    saves: true,
    prepare: async (page) => {
      const group = page
        .getByRole("region", { name: "Merchants" })
        .getByRole("button", { name: /^SAMPLE DELI/ });
      await group.click();
      await expect(group).toHaveAttribute("aria-expanded", "true");
      await page.getByLabel("Category").selectOption({ label: "Dining" });
      return handleOf(page.getByRole("button", { name: /^Accept \d+ Rows?$/ }));
    },
    // The group leaves the list at once. The notice waits for the server, and
    // Merchants stays aria-busy until the server's inbox has arrived.
    shown: [{ fewer: '[aria-label="Merchants"] > ul > li > button[aria-expanded]' }],
    settled: [
      { visible: '[role="status"]', text: "saved" },
      { hidden: '[aria-label="Merchants"][aria-busy="true"]' },
    ],
  },
  {
    name: "review-mark-transfer",
    path: "/review?section=transfers",
    ready: READY.review,
    saves: true,
    prepare: async (page) =>
      handleOf(
        page
          .getByRole("region", { name: "Same Amount Within 3 Days", exact: true })
          .first()
          .getByRole("button", { name: "Mark as Transfer" }),
      ),
    // The pair's match hides at once; the notice waits for the server.
    shown: [{ fewer: 'section[aria-label="Same Amount Within 3 Days"]' }],
    settled: [{ visible: '[role="status"]', text: "transfer" }],
  },
  {
    name: "settings-add-category",
    path: "/settings",
    ready: READY.settings,
    saves: true,
    prepare: async (page) => {
      await page.getByLabel("New Category").locator("visible=true").fill("Bench Category");
      return handleOf(page.getByRole("button", { name: "Add Category" }).locator("visible=true"));
    },
    // The row shows at once. The button reads "Adding..." from that same commit
    // (useTransition's pending and useOptimistic update together) until the
    // server's answer and its re-render land.
    shown: [{ visible: READY.settings, text: "Bench Category" }],
    settled: [
      { visible: READY.settings, text: "Bench Category" },
      { visible: 'button[type="submit"]', text: "Add Category" },
    ],
  },
  {
    name: "budget-previous-month",
    path: budgetPath,
    ready: READY.budget,
    saves: false,
    prepare: async (page) => handleOf(page.getByRole("link", { name: "Previous month" }).locator("visible=true").first()),
    settled: [{ url: `month=${config.lastMonth}` }, { changed: READY.budget }],
  },
  {
    name: "budget-view-combined",
    path: budgetPath,
    ready: READY.budget,
    saves: false,
    prepare: async (page) =>
      handleOf(page.getByRole("navigation", { name: "Budget view" }).getByRole("link", { name: "Combined" })),
    settled: [{ url: "view=combined" }, { changed: READY.budget }],
  },
  {
    name: "transactions-previous-month",
    path: `/transactions?month=${config.month}`,
    ready: READY.transactions,
    saves: false,
    prepare: async (page) => handleOf(page.getByRole("link", { name: "Previous month" }).locator("visible=true").first()),
    settled: [{ url: `month=${config.lastMonth}` }, { changed: READY.transactions }],
  },
  {
    name: "accounts-period-all-months",
    path: `/accounts?account=${card}`,
    ready: READY.accounts,
    saves: false,
    prepare: async (page) =>
      handleOf(page.getByRole("navigation", { name: "Period" }).getByRole("link", { name: "All Months", exact: true })),
    settled: [{ url: "period=all" }, { changed: READY.accounts }],
  },
];

/**
 * A run only counts if the app didn't answer with an error, which also settles
 * the screen. Only the app's own error UI counts, never Next's route announcer.
 */
async function assertNoErrorShown(page: Page): Promise<void> {
  const messages = await page.locator(MESSAGE_SELECTOR).locator("visible=true").evaluateAll(readMessages);
  const [error] = appErrors(messages);
  if (error !== undefined) throw new Error(`The app showed an error: ${error.slice(0, 200)}`);
}

async function switchAccount(page: Page): Promise<number> {
  const select = await handleOf(page.getByRole("combobox", { name: "Account" }).locator("visible=true").first());
  // Measured like a click: the change the owner's pick fires, then the new account's content.
  const start = await page.evaluate(
    ([element, value]) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set;
      const started = performance.now();
      setter?.call(element, value);
      element.dispatchEvent(new Event("change", { bubbles: true }));
      return started;
    },
    [select, girokonto] as const,
  );
  return page.evaluate(
    ([ready, id, began, limit]) =>
      new Promise<number>((resolve) => {
        const shown = (node: Element) => {
          const box = node.getBoundingClientRect();
          return box.width > 0 || box.height > 0;
        };
        const tick = () => {
          const spent = performance.now() - began;
          if (location.href.includes(`account=${id}`) && [...document.querySelectorAll(ready)].some(shown)) {
            resolve(spent);
          } else if (spent > limit) resolve(Number.NaN);
          else requestAnimationFrame(tick);
        };
        tick();
      }),
    [READY.accounts, girokonto, start, ACTION_TIMEOUT] as const,
  );
}

// --- Tests, one per section, in this order ---

test.describe.configure({ mode: "default" });

test("first hit of each route after the server starts", async ({ browser }) => {
  test.skip(!enabled("pages") || !config.freshServer, "pages not asked for, or the server was already running");
  for (const route of ROUTES) {
    try {
      record({ section: "first-hit", name: route.name, run: 1, metrics: await coldLoad(browser, route) });
    } catch (error) {
      record({ section: "first-hit", name: route.name, run: 1, metrics: {}, error: failure(error) });
    }
  }
});

test("page loads, cold and warm", async ({ browser }) => {
  test.skip(!enabled("pages"), "pages not asked for");

  // Cold-ish: a new context each time, so no cache, cookies aside. Routes take
  // turns within each run, so a slow moment spreads across them.
  for (let run = 1; run <= config.runs; run += 1) {
    for (const route of ROUTES) {
      try {
        record({ section: "page", name: route.name, mode: "cold", run, metrics: await coldLoad(browser, route) });
      } catch (error) {
        record({ section: "page", name: route.name, mode: "cold", run, metrics: {}, error: failure(error) });
      }
    }
  }

  // Warm: one context per route, loaded once untimed, then again each run.
  for (const route of ROUTES) {
    const context = await newContext(browser, { signedOut: route.signedOut });
    await watchReady(context, route.ready);
    const page = await context.newPage();
    try {
      await loadOnce(page, route);
      for (let run = 1; run <= config.runs; run += 1) {
        try {
          record({ section: "page", name: route.name, mode: "warm", run, metrics: await loadOnce(page, route) });
        } catch (error) {
          record({ section: "page", name: route.name, mode: "warm", run, metrics: {}, error: failure(error) });
        }
      }
    } finally {
      await closeContext(context, route.signedOut);
    }
  }
});

test("client-side navigation between every pair of sidebar routes", async ({ browser }) => {
  test.skip(!enabled("nav"), "nav not asked for");
  const tour = navigationTour(SIDEBAR);

  for (let run = 1; run <= config.navRuns; run += 1) {
    const context = await newContext(browser);
    const page = await context.newPage();
    try {
      await openReady(page, "/", READY.overview);
      for (const [from, to] of tour) {
        const name = `${from.name} → ${to.name}`;
        try {
          const link = page.getByRole("link", { name: to.title, exact: true }).first();
          const elapsed = await timeClick(page, await handleOf(link), [{ path: to.path }, { visible: to.ready }]);
          record({ section: "nav", name, run, metrics: { readyMs: elapsed } });
        } catch (error) {
          record({ section: "nav", name, run, metrics: {}, error: failure(error) });
          // Back on the route the tour expects next, so the rest still run.
          await openReady(page, to.path, to.ready);
        }
      }
    } finally {
      await closeContext(context);
    }
  }
});

/** The first Accounts click in a tab that hasn't shown Accounts, though the browser remembers an account. */
const NEW_TAB_CLICKS = [
  { name: "new tab → accounts", hover: false },
  { name: "new tab → accounts, hovered first", hover: true },
];

test("the first Accounts click in a new tab, with an account remembered", async ({ browser }) => {
  test.skip(!enabled("nav"), "nav not asked for");

  for (let run = 1; run <= config.navRuns; run += 1) {
    for (const { name, hover } of NEW_TAB_CLICKS) {
      const context = await newContext(browser);
      try {
        // The app writes the cookie itself, so this step fits any version of it.
        const earlier = await context.newPage();
        await openReady(earlier, `/accounts?account=${card}`, READY.accounts);
        await expect
          .poll(async () => (await context.cookies()).find((cookie) => cookie.name === "last-account")?.value)
          .toBe(card);
        await earlier.close();

        const page = await context.newPage();
        // Idle, so the click comes after the page's scripts have taken over its links.
        await page.goto("/", { timeout: PAGE_TIMEOUT, waitUntil: "networkidle" });
        const link = page.getByRole("link", { name: "Accounts", exact: true }).first();
        if (hover) {
          const ahead = page.waitForResponse((response) => new URL(response.url()).pathname === "/accounts");
          await link.hover();
          await (await ahead).finished();
        }
        const elapsed = await timeClick(page, await handleOf(link), [
          { path: "/accounts" },
          { visible: READY.accounts },
        ]);
        record({ section: "nav", name, run, metrics: { readyMs: elapsed } });
      } catch (error) {
        record({ section: "nav", name, run, metrics: {}, error: failure(error) });
      } finally {
        await closeContext(context);
      }
    }
  }
});

test("interactions that save, or change the month, view or period", async ({ browser }) => {
  test.skip(!enabled("interactions"), "interactions not asked for");

  const all = [...INTERACTIONS.map((interaction) => interaction.name), "accounts-switch-to-eur"];
  for (let run = 1; run <= config.interactionRuns; run += 1) {
    for (const name of all) {
      const interaction = INTERACTIONS.find((candidate) => candidate.name === name);
      if (interaction?.saves) restoreRows();
      const context = await newContext(browser);
      const page = await context.newPage();
      try {
        if (interaction === undefined) {
          await openReady(page, `/accounts?account=${card}`, READY.accounts);
          const cost = await measureCost(() => switchAccount(page));
          if (!Number.isFinite(cost.result)) throw new Error("The other account never showed.");
          record({ section: "interaction", name, run, metrics: { settledMs: cost.result } });
          record({ section: "db", name: `action: ${name}`, run, metrics: cost.metrics, detail: cost.detail });
          continue;
        }
        await openReady(page, interaction.path, interaction.ready);
        const target = await interaction.prepare(page, run);
        const cost = await measureCost(() => timeStages(page, target, interactionStages(interaction)));
        await assertNoErrorShown(page);
        record({ section: "interaction", name, run, metrics: cost.result });
        record({ section: "db", name: `action: ${name}`, run, metrics: cost.metrics, detail: cost.detail });
      } catch (error) {
        record({ section: "interaction", name, run, metrics: {}, error: failure(error) });
      } finally {
        await closeContext(context);
      }
    }
  }
  restoreRows();
});

test("CSV import, end to end", async ({ browser }) => {
  test.skip(!enabled("import"), "import not asked for");

  for (const size of config.importSizes) {
    const text = importFileText(size);
    for (let run = 1; run <= config.importRuns; run += 1) {
      restoreRows();
      const context = await newContext(browser);
      const page = await context.newPage();
      const name = `${size.toLocaleString("en-US")} rows`;
      try {
        await openReady(page, "/import", READY.import);
        await page.locator('input[type="file"]').setInputFiles({
          name: IMPORT_FILE_NAME,
          mimeType: "text/csv",
          buffer: Buffer.from(text),
        });
        const button = await handleOf(page.getByRole("button", { name: "Import", exact: true }));
        const cost = await measureCost(() =>
          timeClick(page, button, [{ visible: '[aria-label="Import result"]' }], IMPORT_TIMEOUT),
        );
        await assertNoErrorShown(page);
        const newRows = Number(
          ((await page.locator('[aria-label="Import result"] dd').first().textContent()) ?? "").replaceAll(",", ""),
        );
        record({
          section: "import",
          name,
          run,
          metrics: { doneMs: cost.result, newRows, fileBytes: Buffer.byteLength(text) },
        });
        record({ section: "db", name: `import: ${name}`, run, metrics: cost.metrics, detail: cost.detail });
      } catch (error) {
        record({ section: "import", name, run, metrics: { fileBytes: Buffer.byteLength(text) }, error: failure(error) });
      } finally {
        await closeContext(context);
      }
    }
  }
  restoreRows();
});

/** Waits out the code's 30-second step if this code was used already, since a code is single-use. */
let lastCode = "";
async function freshCode(secret: string): Promise<string> {
  let code = totpCode(secret, Date.now() / 1000);
  while (code === lastCode) {
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    code = totpCode(secret, Date.now() / 1000);
  }
  lastCode = code;
  return code;
}

async function logIn(page: Page, email: string, password: string): Promise<ElementHandle> {
  await openReady(page, "/login", READY.login);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  return handleOf(page.getByRole("button", { name: "Log In" }));
}

type Sight = { name: string; path: string; css: string; text?: string };

const SIGHTS: Sight[] = [
  { name: "code", path: "/login/mfa", css: "h1", text: "Enter Code" },
  { name: "home", path: "/", css: READY.overview },
  { name: "setup", path: "/login/mfa/setup", css: "h1", text: "Set Up Authenticator" },
];

/**
 * Sign-in moves to a new document, which ends any timer in the old one. So each
 * document notes, on its own animation frames, the wall-clock moment each
 * screen first shows, and the click notes its own, both from the browser's clock.
 */
async function watchSights(context: BrowserContext): Promise<void> {
  await context.addInitScript((sights: Sight[]) => {
    const seen: Record<string, number> = {};
    (window as unknown as { __benchSeen: Record<string, number> }).__benchSeen = seen;
    const shown = (element: Element) => {
      const box = element.getBoundingClientRect();
      return box.width > 0 || box.height > 0;
    };
    const started = performance.now();
    const tick = () => {
      for (const sight of sights) {
        if (seen[sight.name] !== undefined || location.pathname !== sight.path) continue;
        const found = [...document.querySelectorAll(sight.css)].some(
          (element) => shown(element) && (sight.text === undefined || (element.textContent ?? "").includes(sight.text)),
        );
        if (found) seen[sight.name] = performance.timeOrigin + performance.now();
      }
      if (performance.now() - started < 120_000) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, SIGHTS);
}

async function timeToSight(page: Page, target: ElementHandle, sight: string): Promise<number> {
  const clickedAt = await page.evaluate((element) => {
    const at = performance.timeOrigin + performance.now();
    (element as HTMLElement).click();
    return at;
  }, target);
  const path = SIGHTS.find(({ name }) => name === sight)!.path;
  await page.waitForURL((url) => url.pathname === path, { timeout: ACTION_TIMEOUT });
  for (let attempt = 0; ; attempt += 1) {
    try {
      const seenAt = await page.waitForFunction(
        (name) => (window as unknown as { __benchSeen?: Record<string, number> }).__benchSeen?.[name],
        sight,
        { timeout: ACTION_TIMEOUT },
      );
      return Number(await seenAt.jsonValue()) - clickedAt;
    } catch (error) {
      // The document can still change once more on the way, such as a redirect.
      if (attempt >= 3 || !/context was destroyed|navigation/i.test(failure(error))) throw error;
    }
  }
}

test("sign-in screens", async ({ browser }) => {
  test.skip(!enabled("auth"), "auth not asked for");
  const secret = readTotpSecret(OWNER);

  for (let run = 1; run <= config.authRuns; run += 1) {
    const context = await newContext(browser, { signedOut: true });
    await watchSights(context);
    const page = await context.newPage();
    try {
      const logInButton = await logIn(page, OWNER.email, OWNER.password);
      const toCode = await timeToSight(page, logInButton, "code");
      record({ section: "auth", name: "log in → Enter Code (/login/mfa)", run, metrics: { readyMs: toCode } });

      await page.getByLabel("Code").fill(await freshCode(secret));
      const verify = await handleOf(page.getByRole("button", { name: "Verify Code" }));
      const toHome = await timeToSight(page, verify, "home");
      record({ section: "auth", name: "verify code → Overview", run, metrics: { readyMs: toHome } });
    } catch (error) {
      record({ section: "auth", name: "owner sign-in", run, metrics: {}, error: failure(error) });
    } finally {
      await context.close();
    }
  }

  // The setup user has no authenticator, so the page is Set Up Authenticator.
  for (let run = 1; run <= Math.min(config.authRuns, 3); run += 1) {
    const context = await newContext(browser, { signedOut: true });
    await watchSights(context);
    const page = await context.newPage();
    try {
      const logInButton = await logIn(page, SETUP_USER.email, SETUP_USER.password);
      const elapsed = await timeToSight(page, logInButton, "setup");
      record({ section: "auth", name: "log in → Set Up Authenticator (/login/mfa/setup)", run, metrics: { readyMs: elapsed } });
    } catch (error) {
      record({ section: "auth", name: "setup user sign-in", run, metrics: {}, error: failure(error) });
    } finally {
      await context.close();
    }
  }
});

test("database and API cost of each page load", async ({ browser }) => {
  test.skip(!enabled("db"), "db not asked for");

  for (let run = 1; run <= config.dbRuns; run += 1) {
    for (const route of ROUTES) {
      const context = await newContext(browser, { signedOut: route.signedOut });
      await watchReady(context, route.ready);
      const page = await context.newPage();
      try {
        const cost = await measureCost(async () => {
          await loadOnce(page, route);
          // Calls the page makes from the browser after it shows count too.
          await page.waitForLoadState("networkidle", { timeout: PAGE_TIMEOUT });
        });
        record({ section: "db", name: `page: ${route.name}`, run, metrics: cost.metrics, detail: cost.detail });
      } catch (error) {
        record({ section: "db", name: `page: ${route.name}`, run, metrics: {}, error: failure(error) });
      } finally {
        await closeContext(context, route.signedOut);
      }
    }
  }
});

async function picture(page: Page, folder: string, name: string): Promise<void> {
  await expect(page.locator("h1").locator("visible=true").first()).toBeVisible({ timeout: PAGE_TIMEOUT });
  await page.waitForLoadState("networkidle", { timeout: PAGE_TIMEOUT }).catch(() => undefined);
  await page.screenshot({ path: join(folder, `${name}.png`), fullPage: true, animations: "disabled" });
}

test("screenshots of every route, laptop and phone", async ({ browser }) => {
  test.skip(!enabled("shots") || config.shotDir === null, "shots not asked for");
  const folder = config.shotDir!;
  mkdirSync(folder, { recursive: true });

  for (const [width, device] of [["desktop", DESKTOP], ["phone", PHONE]] as const) {
    for (const route of ROUTES) {
      const context = await newContext(browser, { signedOut: route.signedOut, device });
      const page = await context.newPage();
      try {
        await page.goto(route.path, { timeout: PAGE_TIMEOUT });
        await picture(page, folder, `${route.name}-${width}`);
      } finally {
        await closeContext(context, route.signedOut);
      }
    }

    // The two sign-in steps after Log In, reached the real way.
    const owner = await newContext(browser, { signedOut: true, device });
    const ownerPage = await owner.newPage();
    await (await logIn(ownerPage, OWNER.email, OWNER.password)).click();
    await ownerPage.waitForURL("**/login/mfa");
    await picture(ownerPage, folder, `login-mfa-${width}`);
    await owner.close();

    const setup = await newContext(browser, { signedOut: true, device });
    const setupPage = await setup.newPage();
    await (await logIn(setupPage, SETUP_USER.email, SETUP_USER.password)).click();
    await setupPage.waitForURL("**/login/mfa/setup");
    await picture(setupPage, folder, `login-mfa-setup-${width}`);
    await setup.close();
  }
  expect(existsSync(folder)).toBe(true);
});
