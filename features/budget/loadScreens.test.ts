import { describe, expect, it, vi } from "vitest";
import type { Countries } from "@/features/settings/countries";
import { shownAccounts } from "@/features/settings/shownCountries";
import { recordingClient, type Tables } from "@/lib/__fixtures__/recordingClient";
import { ignoreReports } from "@/features/monitoring/__fixtures__/fakeReporter";
import { byName, inPositionOrder } from "@/lib/ordering";
import { addDays } from "@/features/fx/dates";
import {
  CURRENT,
  DENSE,
  SEED,
  TEN_TIMES,
  screenTables,
} from "./__fixtures__/screenTables";
import { buildBudgetScreen } from "./budgetScreenData";
import { readCountries } from "@/features/settings/countries";
import {
  loadBudgetViews,
  loadOverviewViews,
} from "./loadScreens";
import { orNull, ratesByDate } from "./readScreens";
import { addMonths } from "./months";
import { buildOverviewScreen } from "./overviewScreenData";
import {
  toLedger,
  type AccountRow,
  type BudgetAmountRow,
  type CategoryRow,
  type TransactionRow,
} from "./rows";
import { viewsFor, type ScreenParams } from "./screenParams";
import { TREND_MONTHS } from "./viewFigures";

const session = vi.hoisted(() => ({ client: null as unknown }));

vi.mock("@/features/auth/requireSession", () => ({
  serverClient: async () => session.client,
}));
vi.mock("@/features/monitoring/report", () => import("@/features/monitoring/__fixtures__/reportsByRoute"));

describe("ratesByDate", () => {
  it("keys the stored rates by date, keeping each rate as text", () => {
    expect(
      ratesByDate([
        { rate_date: "2026-09-30", rate: "1.0837" },
        { rate_date: "2026-10-01", rate: "1.08" },
      ]),
    ).toEqual({ "2026-09-30": "1.0837", "2026-10-01": "1.08" });
  });
});

type ScreenTables = ReturnType<typeof screenTables>;

/**
 * The loaders as they were before their reads were cut: every amount, the
 * month's rows and the trend's rows read whole, and a count of any row on a
 * shown account. The loaders now must give exactly what these give.
 */
function before(tables: ScreenTables) {
  const byId = (a: { id: string }, b: { id: string }) =>
    a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  const accounts = tables.accounts.map(
    ({ id, name, country }) => ({ id, name, country }) as AccountRow,
  );
  const categories = inPositionOrder(tables.categories as CategoryRow[]);
  const amounts = [...(tables.budget_amounts as BudgetAmountRow[])].sort(
    (a, b) =>
      a.month.localeCompare(b.month) ||
      a.country.localeCompare(b.country) ||
      a.category_id.localeCompare(b.category_id),
  );
  const rowsIn = (first: string, end: string) =>
    toLedger(
      (tables.transactions as unknown as TransactionRow[])
        .filter(
          (row) =>
            row.posted_on >= `${first}-01` && row.posted_on < `${end}-01`,
        )
        .sort(byId),
      accounts,
      categories,
      [],
    );
  const ratesFor = (month: string) =>
    ratesByDate(
      (tables.fx_rates as { rate_date: string; rate: string }[]).filter(
        ({ rate_date }) =>
          rate_date >= addDays(`${month}-01`, -7) && rate_date <= `${month}-01`,
      ),
    );

  return {
    budget: (params: ScreenParams) =>
      orNull(async () =>
        buildBudgetScreen(params, {
          categories,
          amounts,
          rates: ratesFor(params.month),
          ledger: rowsIn(params.month, addMonths(params.month, 1)),
          links: [],
        }), ignoreReports),
    overview: (params: ScreenParams, countries: Countries | null) =>
      orNull(async () => {
        const shown = new Set(
          shownAccounts(accounts, countries).map(({ id }) => id),
        );
        return buildOverviewScreen(params, CURRENT, {
          categories,
          amounts,
          rates: ratesByDate(tables.fx_rates as { rate_date: string; rate: string }[]),
          ledger: rowsIn(params.month, addMonths(params.month, 1)),
          trendLedger: rowsIn(
            addMonths(CURRENT, 1 - TREND_MONTHS),
            addMonths(CURRENT, 1),
          ),
          lastMonthLedger: rowsIn(addMonths(params.month, -1), params.month),
          hasTransactions: (
            tables.transactions as unknown as TransactionRow[]
          ).some((row) => shown.has(row.account_id)),
          savings: {
            accounts: tables.accounts.filter(({ is_savings }) => is_savings).sort(byName),
            rows: tables.transactions
              .filter(({ account_id }) => account_id === "acct-savings")
              .map((row) => ({
                accountId: "acct-savings",
                postedOn: String(row.posted_on),
                amountMinor: Number(row.amount_minor),
                baseMinor: Number(row.base_amount_minor),
                balanceMinor: Number(row.balance_minor),
              })),
            entries: [],
          },
        });
      }, ignoreReports),
  };
}

const MONTHS = [
  CURRENT,
  addMonths(CURRENT, -1),
  // The seed's empty month.
  addMonths(CURRENT, -3),
  addMonths(CURRENT, -11),
  // Just before the trend, and after it.
  addMonths(CURRENT, -12),
  addMonths(CURRENT, 1),
  "2020-01",
];

const COUNTRIES: (Countries | null)[] = ["us-only", "us-and-germany", null];

/** The seed, with the US amounts of two months ago gone, so two months tie as nearest. */
function withGap(tables: ScreenTables): ScreenTables {
  const gap = addMonths(CURRENT, -2);
  return {
    ...tables,
    budget_amounts: tables.budget_amounts.filter(
      (row) => !(row.month === gap && row.country === "US"),
    ),
  };
}

/** Only rows from before the trend, so no trend row says there's a row at all. */
function onlyOldRows(tables: ScreenTables): ScreenTables {
  const old = addMonths(CURRENT, -20);
  return {
    ...tables,
    transactions: tables.transactions
      .filter((row) => String(row.posted_on) < `${addMonths(CURRENT, -12)}-01`)
      .concat(
        tables.transactions
          .slice(0, 3)
          .map((row) => ({ ...row, posted_on: `${old}-10` })),
      ),
  };
}

/** Germany's rows only, so US Only has nothing on a shown account. */
function onlyGermanRows(tables: ScreenTables): ScreenTables {
  return {
    ...tables,
    transactions: tables.transactions.filter(
      (row) => row.account_id === "acct-giro",
    ),
  };
}

function withNoRows(tables: ScreenTables): ScreenTables {
  return { ...tables, transactions: [] };
}

const DATASETS: [string, ScreenTables][] = [
  ["the seed", screenTables(SEED)],
  ["ten times the seed", screenTables(TEN_TIMES)],
  ["quarters past a page", screenTables(DENSE)],
  ["a month with no US amounts", withGap(screenTables(SEED))],
  ["only rows from before the trend", onlyOldRows(screenTables(TEN_TIMES))],
  ["only German rows", onlyGermanRows(screenTables(SEED))],
  ["no rows", withNoRows(screenTables(SEED))],
];

function readFrom(tables: Tables) {
  const recording = recordingClient(tables);
  session.client = recording.client;
  return recording;
}

/** All but the savings balance's read, which savingsFigures.test.ts checks. */
const transactionReads = (recording: ReturnType<typeof recordingClient>) =>
  recording.requests.filter(
    ({ table, columns }) => table === "transactions" && !columns.includes("balance_minor"),
  );

/** The settings row, read through the same fake, so its round trip is counted. */
function withSettings(tables: ScreenTables, countries: Countries): Tables {
  return { ...tables, settings: [{ countries }] };
}

const ALL_NULL = (views: readonly string[]) =>
  Object.fromEntries(views.map((view) => [view, null]));

describe("loadOverviewViews", () => {
  it.each(DATASETS)(
    "gives each view what reading every row gave, all from one load, for %s",
    async (_name, tables) => {
      const reference = before(tables);
      for (const countries of COUNTRIES) {
        for (const month of MONTHS) {
          readFrom(tables);
          const { views, screens } = await loadOverviewViews(
            month,
            CURRENT,
            countries,
          );
          expect(views).toEqual(viewsFor(countries));
          expect(Object.keys(screens)).toEqual([...views]);
          for (const view of views) {
            expect(screens[view], `${countries} ${month} ${view}`).toEqual(
              await reference.overview({ month, view }, countries),
            );
          }
        }
      }
    },
    20_000,
  );

  it.each([
    ["the seed", screenTables(SEED)],
    ["ten times the seed", screenTables(TEN_TIMES)],
    // Was 2: each quarter's count, then its second page.
    ["quarters past a page", screenTables(DENSE)],
  ])("waits one round trip, for %s", async (_name, tables) => {
    const recording = readFrom(tables);

    await loadOverviewViews(CURRENT, CURRENT, "us-only");

    expect(recording.serialRoundTrips()).toBe(1);
  });

  it("reads quarters that pass a page, as the bench's scale 10 has", async () => {
    const recording = readFrom(screenTables(DENSE));

    await loadOverviewViews(CURRENT, CURRENT);

    const pages = transactionReads(recording);
    const full = pages.filter(({ rows }) => rows === 1000);
    expect(full).toHaveLength(TREND_MONTHS / 3);
    expect(pages.every(({ wave }) => wave === 1)).toBe(true);
  });

  it.each(["us-only", "us-and-germany"] as const)(
    "reads the countries setting in the same round trip as the rest, for %s",
    async (countries) => {
      const recording = readFrom(withSettings(screenTables(SEED), countries));

      const { views } = await loadOverviewViews(
        CURRENT,
        CURRENT,
        readCountries(recording.client),
      );

      expect(views).toEqual(viewsFor(countries));
      const settings = recording.requests.filter(
        ({ table }) => table === "settings",
      );
      expect(settings.map(({ wave }) => wave)).toEqual([1]);
      expect(recording.serialRoundTrips()).toBe(1);
    },
  );

  it("throws when the countries setting can't be read, as the page did", async () => {
    const recording = readFrom(screenTables(SEED));

    await expect(
      loadOverviewViews(
        CURRENT,
        CURRENT,
        Promise.reject(new Error("Couldn't read settings.")),
      ),
    ).rejects.toThrow("Couldn't read settings.");
    // The reads had already started, alongside the settings read.
    expect(recording.requests.length).toBeGreaterThan(0);
  });

  it("reads the trend in quarters, and not the month again when the trend holds it", async () => {
    const recording = readFrom(screenTables(TEN_TIMES));

    await loadOverviewViews(CURRENT, CURRENT);

    const reads = transactionReads(recording);
    // Each quarter's counted first page, and its second asked for with it,
    // which is empty here.
    expect(reads.filter(({ counted }) => counted)).toHaveLength(TREND_MONTHS / 3);
    expect(reads).toHaveLength((TREND_MONTHS / 3) * 2);
    expect(reads.every(({ rows }) => rows < 1000)).toBe(true);
    expect(reads.filter(({ counted }) => !counted).every(({ rows }) => rows === 0)).toBe(true);
  });

  it.each<[string, number, number[]]>([
    ["the trend's second month", -10, []],
    ["the trend's first month", -11, [-12]],
    ["a month before the trend", -20, [-20, -21]],
    ["next month", 1, [1]],
  ])(
    "reads what the trend lacks of a month and the one before it, at the same time, for %s",
    async (_name, ago, alone) => {
      const recording = readFrom(screenTables(TEN_TIMES));

      await loadOverviewViews(addMonths(CURRENT, ago), CURRENT);

      // After the trend's two requests a quarter.
      const reads = transactionReads(recording).slice((TREND_MONTHS / 3) * 2);
      expect(reads.map(({ filters }) => filters)).toEqual(
        alone.map((month) => [
          "hidden=eq.false",
          `posted_on=gte.${addMonths(CURRENT, month)}-01`,
          `posted_on=lt.${addMonths(CURRENT, month + 1)}-01`,
        ]),
      );
      expect(recording.serialRoundTrips()).toBe(1);
    },
  );

  it("reads no row's text and no hidden row", async () => {
    const recording = readFrom(screenTables(SEED));

    await loadOverviewViews(CURRENT, CURRENT);

    for (const { columns, filters } of transactionReads(recording)) {
      expect(columns).not.toMatch(/description|note/);
      expect(filters).toContain("hidden=eq.false");
    }
  });

  it("reads only the month's amounts", async () => {
    const recording = readFrom(screenTables(TEN_TIMES));

    await loadOverviewViews(CURRENT, CURRENT);

    const reads = recording.requests.filter(
      ({ table }) => table === "budget_amounts",
    );
    expect(reads.map(({ filters }) => filters)).toEqual([
      [`month=eq.${CURRENT}`],
    ]);
  });

  it("reads the rate once, for Combined, whatever view the address names", async () => {
    for (const countries of COUNTRIES) {
      const recording = readFrom(screenTables(SEED));
      await loadOverviewViews(CURRENT, CURRENT, countries);
      const rates = recording.requests.filter(
        ({ table }) => table === "fx_rates",
      );
      expect(rates, String(countries)).toHaveLength(1);
    }
  });

  it("leaves the US and Germany views as they were when the rate can't be read", async () => {
    const tables = screenTables(SEED);
    const reference = before(tables);
    for (const countries of COUNTRIES) {
      session.client = recordingClient(tables, { failingTable: "fx_rates" }).client;

      const { views, screens } = await loadOverviewViews(CURRENT, CURRENT, countries);

      for (const view of views) {
        expect(screens[view], `${countries} ${view}`).toEqual(
          view === "combined"
            ? null
            : await reference.overview({ month: CURRENT, view }, countries),
        );
      }
    }
  });

  it("asks whether there's any row only when no trend row is on a shown account", async () => {
    const recording = readFrom(onlyOldRows(screenTables(TEN_TIMES)));

    const { screens } = await loadOverviewViews(CURRENT, CURRENT);

    expect(screens.us?.status).toBe("ready");
    expect(recording.serialRoundTrips()).toBe(2);
  });

  it("gives null for every view when a read they share fails", async () => {
    for (const table of ["transactions", "budget_amounts", "accounts", "reimbursement_links"]) {
      session.client = recordingClient(screenTables(SEED), {
        failingTable: table,
      }).client;
      const { views, screens } = await loadOverviewViews(
        CURRENT,
        CURRENT,
        "us-and-germany",
      );
      expect(screens, table).toEqual(ALL_NULL(views));
    }
  });
});

describe("loadBudgetViews", () => {
  it.each(DATASETS)(
    "gives each view what reading every row gave, all from one load, for %s",
    async (_name, tables) => {
      const reference = before(tables);
      for (const countries of COUNTRIES) {
        for (const month of MONTHS) {
          readFrom(tables);
          const { views, screens } = await loadBudgetViews(month, countries);
          expect(views).toEqual(viewsFor(countries));
          expect(Object.keys(screens)).toEqual([...views]);
          for (const view of views) {
            expect(screens[view], `${countries} ${month} ${view}`).toEqual(
              await reference.budget({ month, view }),
            );
          }
        }
      }
    },
    20_000,
  );

  it("offers the nearest month's amounts, the earlier on a tie", async () => {
    readFrom(withGap(screenTables(SEED)));

    const { screens } = await loadBudgetViews(addMonths(CURRENT, -2));

    expect(screens.us?.status === "ready" && screens.us.setup).toMatchObject({
      kind: "copy",
      from: addMonths(CURRENT, -3),
    });
  });

  it.each(COUNTRIES)("waits one round trip, for %s", async (countries) => {
    const recording = readFrom(screenTables(TEN_TIMES));

    await loadBudgetViews(CURRENT, countries);

    expect(recording.serialRoundTrips()).toBe(1);
  });

  it.each(["us-only", "us-and-germany"] as const)(
    "reads the countries setting in the same round trip as the rest, for %s",
    async (countries) => {
      const recording = readFrom(withSettings(screenTables(SEED), countries));

      const { views } = await loadBudgetViews(
        CURRENT,
        readCountries(recording.client),
      );

      expect(views).toEqual(viewsFor(countries));
      expect(recording.serialRoundTrips()).toBe(1);
    },
  );

  it("throws when the countries setting can't be read, as the page did", async () => {
    readFrom(screenTables(SEED));

    await expect(
      loadBudgetViews(CURRENT, Promise.reject(new Error("Couldn't read settings."))),
    ).rejects.toThrow("Couldn't read settings.");
  });

  it("reads the month's amounts and one either side for each country, not every month's", async () => {
    const recording = readFrom(screenTables(TEN_TIMES));

    await loadBudgetViews(CURRENT, "us-and-germany");

    const reads = recording.requests.filter(
      ({ table }) => table === "budget_amounts",
    );
    expect(reads.map(({ filters }) => filters)).toEqual([
      [`month=eq.${CURRENT}`],
      ["country=eq.US", `month=lt.${CURRENT}`],
      ["country=eq.US", `month=gte.${addMonths(CURRENT, 1)}`],
      ["country=eq.DE", `month=lt.${CURRENT}`],
      ["country=eq.DE", `month=gte.${addMonths(CURRENT, 1)}`],
    ]);
    // The month's 8 amounts, and the month before for each country.
    expect(reads.reduce((sum, { rows }) => sum + rows, 0)).toBe(8 + 2);
  });

  it("leaves the other views as they were when one view's own read fails", async () => {
    const tables = screenTables(SEED);
    const reference = before(tables);
    const cases = [
      { failingTable: "fx_rates", broken: "combined" },
      { failingFilter: "country=eq.DE", broken: "germany" },
      { failingFilter: "country=eq.US", broken: "us" },
    ] as const;
    for (const { broken, ...failing } of cases) {
      for (const countries of COUNTRIES) {
        session.client = recordingClient(tables, failing).client;

        const { views, screens } = await loadBudgetViews(CURRENT, countries);

        for (const view of views) {
          expect(screens[view], `${broken} ${countries} ${view}`).toEqual(
            view === broken
              ? null
              : await reference.budget({ month: CURRENT, view }),
          );
        }
      }
    }
  });

  it("gives null for every view when a read they share fails", async () => {
    for (const table of ["transactions", "budget_amounts", "categories", "reimbursement_links"]) {
      session.client = recordingClient(screenTables(SEED), {
        failingTable: table,
      }).client;
      const { views, screens } = await loadBudgetViews(CURRENT, "us-and-germany");
      expect(screens, table).toEqual(ALL_NULL(views));
    }
  });
});
