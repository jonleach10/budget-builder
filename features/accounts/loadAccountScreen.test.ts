import { describe, expect, it, vi } from "vitest";
import {
  CURRENT,
  SEED,
  TEN_TIMES,
  TODAY as SCREEN_TODAY,
  screenTables,
} from "@/features/budget/__fixtures__/screenTables";
import { orNull } from "@/features/budget/loadScreens";
import { addMonths } from "@/features/budget/months";
import { ignoreReports } from "@/features/monitoring/__fixtures__/fakeReporter";
import type { Countries } from "@/features/settings/countries";
import { shownAccounts } from "@/features/settings/shownCountries";
import {
  recordingClient,
  type RecordingOptions,
} from "@/lib/__fixtures__/recordingClient";
import { inPositionOrder } from "@/lib/ordering";
import {
  buildAccountScreen,
  chooseAccount,
  type AccountRecord,
  type AccountTransactionRow,
} from "./accountScreenData";
import { SHORTCUTS, shortcutPeriod, type PeriodChoice } from "./period";
import { loadAccountScreen } from "./loadAccountScreen";

const session = vi.hoisted(() => ({ client: null as unknown }));

vi.mock("@/features/auth/requireSession", () => ({
  serverClient: async () => session.client,
}));

const CARD = {
  id: "acct-card",
  name: "Joint Card",
  last_four: "2222",
  country: "US",
  currency: "USD",
};
const GIROKONTO = {
  id: "acct-de",
  name: "Girokonto",
  last_four: "3333",
  country: "DE",
  currency: "EUR",
};

const PERIOD: PeriodChoice = { kind: "range", from: "2026-10", to: "2026-10" };
const TODAY = "2026-11-15";

/** Every read comes back in one page, and no account has rows. */
function fakeClient() {
  function query(data: unknown) {
    const builder = {
      select: () => builder,
      eq: () => builder,
      gte: () => builder,
      lt: () => builder,
      limit: () => builder,
      order: () => builder,
      range: () => builder,
      then: (onDone: (value: unknown) => unknown) =>
        Promise.resolve({ data, error: null }).then(onDone),
    };
    return builder;
  }

  return {
    from(table: string) {
      if (table === "accounts") return query([GIROKONTO, CARD]);
      return query([]);
    },
  };
}

describe("loadAccountScreen", () => {
  it("offers German accounts with US and Germany", async () => {
    session.client = fakeClient();

    const screen = await loadAccountScreen("acct-de", PERIOD, TODAY, "us-and-germany");

    expect(screen?.picker?.selected).toBe("acct-de");
    expect(screen?.picker?.options.map(({ id }) => id)).toEqual([
      "acct-de",
      "acct-card",
    ]);
  });

  // The address or the last-account cookie can still name it from before.
  it("falls back from a German account with US Only, as from a missing one", async () => {
    session.client = fakeClient();

    const screen = await loadAccountScreen("acct-de", PERIOD, TODAY, "us-only");

    expect(screen?.picker?.selected).toBe("acct-card");
    expect(screen?.picker?.options.map(({ id }) => id)).toEqual(["acct-card"]);
  });
});

type ScreenTables = ReturnType<typeof screenTables>;

/** The loader as it was before its reads were cut: every row of the chosen account. */
function before(
  tables: ScreenTables,
  accountId: string | null,
  period: PeriodChoice,
  countries: Countries,
) {
  const accounts = shownAccounts(
    [...(tables.accounts as AccountRecord[])].sort((a, b) =>
      a.id < b.id ? -1 : 1,
    ),
    countries,
  );
  const account = chooseAccount(accounts, accountId);
  const rows =
    account === null
      ? []
      : (tables.transactions as unknown as AccountTransactionRow[])
          .filter((row) => row.account_id === account.id)
          .sort((a, b) => (a.id < b.id ? -1 : 1));
  return orNull(async () =>
    buildAccountScreen({
      accounts,
      accountId,
      rows,
      links: [],
      categories: inPositionOrder(tables.categories),
      period,
      today: SCREEN_TODAY,
    }), ignoreReports);
}

/** The card's first row moved back and hidden, so only a hidden row starts its span. */
function withHiddenEdges(tables: ScreenTables): ScreenTables {
  const old = addMonths(CURRENT, -30);
  return {
    ...tables,
    transactions: [
      ...tables.transactions,
      {
        ...tables.transactions.find(({ account_id }) => account_id === "acct-card")!,
        id: "ffffffff-hidden",
        posted_on: `${old}-04`,
        hidden: true,
      },
    ].map((row) =>
      // Every savings row hidden: an account whose rows are all hidden.
      row.account_id === "acct-savings" ? { ...row, hidden: true } : row,
    ),
  };
}

const PERIODS: PeriodChoice[] = [
  ...SHORTCUTS.map((shortcut) => shortcutPeriod(shortcut, SCREEN_TODAY)),
  { kind: "range", from: addMonths(CURRENT, -2), to: CURRENT },
  { kind: "range", from: addMonths(CURRENT, -30), to: addMonths(CURRENT, -25) },
  { kind: "range", from: addMonths(CURRENT, -20), to: addMonths(CURRENT, -20) },
  { kind: "range", from: addMonths(CURRENT, -39), to: CURRENT },
  { kind: "range", from: addMonths(CURRENT, -4), to: CURRENT },
  { kind: "range", from: addMonths(CURRENT, 2), to: addMonths(CURRENT, 3) },
  { kind: "range", from: "2019-01", to: "2019-03" },
];

const ACCOUNT_IDS = [
  "acct-card",
  "acct-giro",
  "acct-de-empty",
  "acct-savings",
  null,
  "acct-missing",
];

// The bigger tables take only the accounts that differ there, to keep the test quick.
const DATASETS: [string, ScreenTables, (string | null)[]][] = [
  ["the seed", screenTables(SEED), ACCOUNT_IDS],
  ["ten times the seed", screenTables(TEN_TIMES), ["acct-card", "acct-giro", null]],
  ["hidden rows at the edges", withHiddenEdges(screenTables(SEED)), ACCOUNT_IDS],
];

function readFrom(tables: ScreenTables, options: RecordingOptions = {}) {
  const recording = recordingClient(tables, options);
  session.client = recording.client;
  return recording;
}

describe("loadAccountScreen's reads", () => {
  it.each(DATASETS)(
    "give what reading every row gave, for %s",
    async (_name, tables, accountIds) => {
      for (const countries of ["us-only", "us-and-germany"] as const) {
        for (const accountId of accountIds) {
          for (const period of PERIODS) {
            readFrom(tables);
            expect(
              await loadAccountScreen(accountId, period, SCREEN_TODAY, countries),
              `${countries} ${accountId} ${JSON.stringify(period)}`,
            ).toEqual(await before(tables, accountId, period, countries));
          }
        }
      }
    },
    20_000,
  );

  it.each([
    ["the seed", screenTables(SEED)],
    ["ten times the seed", screenTables(TEN_TIMES)],
  ])(
    "wait one round trip for the account asked for, for %s",
    async (_name, tables) => {
      const recording = readFrom(tables);

      await loadAccountScreen(
        "acct-card",
        shortcutPeriod("last-3-months", SCREEN_TODAY),
        SCREEN_TODAY,
        "us-and-germany",
      );

      expect(recording.serialRoundTrips()).toBe(1);
    },
  );

  it("read only the months a dated period needs, with no hidden row", async () => {
    const recording = readFrom(screenTables(TEN_TIMES));

    await loadAccountScreen(
      "acct-card",
      shortcutPeriod("last-3-months", SCREEN_TODAY),
      SCREEN_TODAY,
      "us-and-germany",
    );

    const rowReads = recording.requests.filter(
      ({ table, columns }) => table === "transactions" && columns !== "posted_on",
    );
    expect(rowReads.map(({ filters }) => filters)).toEqual([
      [
        "account_id=eq.acct-card",
        "hidden=eq.false",
        `posted_on=gte.${addMonths(CURRENT, -6)}-01`,
        `posted_on=lt.${CURRENT}-01`,
      ],
    ]);
  });

  it("read every row for All Months, its first three pages together", async () => {
    const recording = readFrom(screenTables(TEN_TIMES));

    await loadAccountScreen("acct-card", { kind: "all" }, SCREEN_TODAY, "us-and-germany");

    const pages = recording.requests.filter(
      ({ table, columns }) => table === "transactions" && columns !== "posted_on",
    );
    // 2,320 rows: three pages in the first round. Was a counted page, then the
    // other two: 2 round trips.
    expect(pages.map(({ wave, counted }) => [wave, counted])).toEqual([
      [1, true],
      [1, false],
      [1, false],
    ]);
    expect(recording.serialRoundTrips()).toBe(1);
  });

  it("read a dated period's rows in one page when they fit, with nothing asked for ahead", async () => {
    const recording = readFrom(screenTables(TEN_TIMES));

    await loadAccountScreen(
      "acct-card",
      shortcutPeriod("this-month", SCREEN_TODAY),
      SCREEN_TODAY,
      "us-and-germany",
    );

    const pages = recording.requests.filter(
      ({ table, columns }) => table === "transactions" && columns !== "posted_on",
    );
    expect(pages).toHaveLength(1);
  });

  it("read the first account's rows after the accounts when none is asked for", async () => {
    const recording = readFrom(screenTables(SEED));

    const screen = await loadAccountScreen(
      null,
      shortcutPeriod("last-3-months", SCREEN_TODAY),
      SCREEN_TODAY,
      "us-and-germany",
    );

    expect(screen?.picker?.selected).toBe("acct-card");
    expect(recording.serialRoundTrips()).toBe(2);
  });

  it("don't fail the page when the account asked for isn't shown and its rows can't be read", async () => {
    readFrom(screenTables(SEED), { failingFilter: "account_id=eq.acct-giro" });

    const screen = await loadAccountScreen(
      "acct-giro",
      shortcutPeriod("last-3-months", SCREEN_TODAY),
      SCREEN_TODAY,
      "us-only",
    );

    expect(screen?.status).toBe("ready");
    expect(screen?.picker?.selected).toBe("acct-card");
  });

  it("give null when the shown account's rows can't be read", async () => {
    readFrom(screenTables(SEED), { failingFilter: "account_id=eq.acct-card" });

    expect(
      await loadAccountScreen(
        "acct-card",
        shortcutPeriod("last-3-months", SCREEN_TODAY),
        SCREEN_TODAY,
        "us-only",
      ),
    ).toBeNull();
  });
});
