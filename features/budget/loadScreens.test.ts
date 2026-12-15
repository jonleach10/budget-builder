import { describe, expect, it, vi } from "vitest";
import type { Countries } from "@/features/settings/countries";
import { shownAccounts } from "@/features/settings/shownCountries";
import { recordingClient, type Tables } from "@/lib/__fixtures__/recordingClient";
import { inPositionOrder } from "@/lib/ordering";
import { addDays } from "@/features/fx/dates";
import {
  CURRENT,
  SEED,
  TEN_TIMES,
  screenTables,
} from "./__fixtures__/screenTables";
import { buildBudgetScreen } from "./budgetScreenData";
import {
  loadBudgetScreen,
  loadOverviewScreen,
  orNull,
  ratesByDate,
} from "./loadScreens";
import { addMonths } from "./months";
import { buildOverviewScreen } from "./overviewScreenData";
import {
  toLedger,
  type AccountRow,
  type BudgetAmountRow,
  type CategoryRow,
  type TransactionRow,
} from "./rows";
import { VIEWS, type ScreenParams } from "./screenParams";
import { TREND_MONTHS } from "./viewFigures";

const session = vi.hoisted(() => ({ client: null as unknown }));

vi.mock("@/features/auth/requireSession", () => ({
  serverClient: async () => session.client,
}));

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
        }),
      ),
    overview: (params: ScreenParams, countries: Countries | null) =>
      orNull(async () => {
        const shown = new Set(
          shownAccounts(accounts, countries).map(({ id }) => id),
        );
        return buildOverviewScreen(params, CURRENT, {
          categories,
          amounts,
          rates: ratesFor(params.month),
          ledger: rowsIn(params.month, addMonths(params.month, 1)),
          trendLedger: rowsIn(
            addMonths(CURRENT, 1 - TREND_MONTHS),
            addMonths(CURRENT, 1),
          ),
          hasTransactions: (
            tables.transactions as unknown as TransactionRow[]
          ).some((row) => shown.has(row.account_id)),
        });
      }),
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

const transactionReads = (recording: ReturnType<typeof recordingClient>) =>
  recording.requests.filter(({ table }) => table === "transactions");

describe("loadOverviewScreen", () => {
  it.each(DATASETS)(
    "gives what reading every row gave, for %s",
    async (_name, tables) => {
      const reference = before(tables);
      for (const countries of COUNTRIES) {
        for (const month of MONTHS) {
          for (const view of VIEWS) {
            const params = { month, view };
            readFrom(tables);
            expect(
              await loadOverviewScreen(params, CURRENT, countries),
              `${countries} ${month} ${view}`,
            ).toEqual(await reference.overview(params, countries));
          }
        }
      }
    },
    20_000,
  );

  it.each([
    ["the seed", screenTables(SEED)],
    ["ten times the seed", screenTables(TEN_TIMES)],
  ])("waits one round trip, for %s", async (_name, tables) => {
    const recording = readFrom(tables);

    await loadOverviewScreen({ month: CURRENT, view: "us" }, CURRENT, "us-only");

    expect(recording.serialRoundTrips()).toBe(1);
  });

  it("reads the trend in quarters, and not the month again when the trend holds it", async () => {
    const recording = readFrom(screenTables(TEN_TIMES));

    await loadOverviewScreen({ month: CURRENT, view: "us" }, CURRENT);

    const reads = transactionReads(recording);
    expect(reads).toHaveLength(TREND_MONTHS / 3);
    expect(reads.every(({ rows }) => rows < 1000)).toBe(true);
  });

  it("reads a month outside the trend on its own, at the same time", async () => {
    const recording = readFrom(screenTables(TEN_TIMES));

    await loadOverviewScreen(
      { month: addMonths(CURRENT, -20), view: "us" },
      CURRENT,
    );

    expect(transactionReads(recording)).toHaveLength(TREND_MONTHS / 3 + 1);
    expect(recording.serialRoundTrips()).toBe(1);
  });

  it("reads no row's text and no hidden row", async () => {
    const recording = readFrom(screenTables(SEED));

    await loadOverviewScreen({ month: CURRENT, view: "us" }, CURRENT);

    for (const { columns, filters } of transactionReads(recording)) {
      expect(columns).not.toMatch(/description|note/);
      expect(filters).toContain("hidden=eq.false");
    }
  });

  it("reads only the month's amounts", async () => {
    const recording = readFrom(screenTables(TEN_TIMES));

    await loadOverviewScreen({ month: CURRENT, view: "us" }, CURRENT);

    const reads = recording.requests.filter(
      ({ table }) => table === "budget_amounts",
    );
    expect(reads.map(({ filters }) => filters)).toEqual([
      [`month=eq.${CURRENT}`],
    ]);
  });

  it("reads a rate only for Combined", async () => {
    for (const view of VIEWS) {
      const recording = readFrom(screenTables(SEED));
      await loadOverviewScreen({ month: CURRENT, view }, CURRENT);
      const rates = recording.requests.filter(
        ({ table }) => table === "fx_rates",
      );
      expect(rates, view).toHaveLength(view === "combined" ? 1 : 0);
    }
  });

  it("asks whether there's any row only when no trend row is on a shown account", async () => {
    const recording = readFrom(onlyOldRows(screenTables(TEN_TIMES)));

    const screen = await loadOverviewScreen(
      { month: CURRENT, view: "us" },
      CURRENT,
    );

    expect(screen?.status).toBe("ready");
    expect(recording.serialRoundTrips()).toBe(2);
  });

  it("gives null when a read fails", async () => {
    for (const table of ["transactions", "budget_amounts", "accounts"]) {
      session.client = recordingClient(screenTables(SEED), {
        failingTable: table,
      }).client;
      expect(
        await loadOverviewScreen({ month: CURRENT, view: "us" }, CURRENT),
        table,
      ).toBeNull();
    }
  });
});

describe("loadBudgetScreen", () => {
  it.each(DATASETS)(
    "gives what reading every row gave, for %s",
    async (_name, tables) => {
      const reference = before(tables);
      for (const month of MONTHS) {
        for (const view of VIEWS) {
          const params = { month, view };
          readFrom(tables);
          expect(await loadBudgetScreen(params), `${month} ${view}`).toEqual(
            await reference.budget(params),
          );
        }
      }
    },
    20_000,
  );

  it("offers the nearest month's amounts, the earlier on a tie", async () => {
    readFrom(withGap(screenTables(SEED)));

    const screen = await loadBudgetScreen({
      month: addMonths(CURRENT, -2),
      view: "us",
    });

    expect(screen?.status === "ready" && screen.setup).toMatchObject({
      kind: "copy",
      from: addMonths(CURRENT, -3),
    });
  });

  it.each(VIEWS)("waits one round trip, in %s", async (view) => {
    const recording = readFrom(screenTables(TEN_TIMES));

    await loadBudgetScreen({ month: CURRENT, view });

    expect(recording.serialRoundTrips()).toBe(1);
  });

  it("reads the month's amounts and one either side, not every month's", async () => {
    const recording = readFrom(screenTables(TEN_TIMES));

    await loadBudgetScreen({ month: CURRENT, view: "germany" });

    const reads = recording.requests.filter(
      ({ table }) => table === "budget_amounts",
    );
    expect(reads.map(({ filters }) => filters)).toEqual([
      [`month=eq.${CURRENT}`],
      ["country=eq.DE", `month=lt.${CURRENT}`],
      ["country=eq.DE", `month=gte.${addMonths(CURRENT, 1)}`],
    ]);
    expect(reads.reduce((sum, { rows }) => sum + rows, 0)).toBe(8 + 1);
  });

  it("gives null when a read fails", async () => {
    for (const table of ["transactions", "budget_amounts", "categories"]) {
      session.client = recordingClient(screenTables(SEED), {
        failingTable: table,
      }).client;
      expect(
        await loadBudgetScreen({ month: CURRENT, view: "us" }),
        table,
      ).toBeNull();
    }
  });
});
