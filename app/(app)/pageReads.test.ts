import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CURRENT,
  SEED,
  screenTables,
} from "@/features/budget/__fixtures__/screenTables";
import type { Countries } from "@/features/settings/countries";
import { recordingClient } from "@/lib/__fixtures__/recordingClient";
import AccountsPage from "./accounts/page";
import BudgetPage from "./budget/page";
import OverviewPage from "./page";
import RecurringPage from "./recurring/page";
import ReviewPage from "./review/page";
import RulesPage from "./rules/page";
import SettingsPage from "./settings/page";
import TransactionsPage from "./transactions/page";
import TripPage from "./trips/[id]/page";
import TripsPage from "./trips/page";

/**
 * What each page did, in order: the session check's start and end, each Supabase
 * client handed out, and the countries setting asked for. Reads go through a fake
 * that records which round trip each was in.
 */
const page = vi.hoisted(() => ({
  events: [] as string[],
  recording: null as null | {
    client: unknown;
    serialRoundTrips: () => number;
    requests: { table: string; wave: number }[];
  },
}));

vi.mock("@/features/auth/requireSession", () => ({
  requireSession: async () => {
    page.events.push("session start");
    // The session check is a round trip of its own, to Supabase Auth.
    await new Promise((done) => setTimeout(done, 0));
    page.events.push("session done");
  },
  serverClient: async () => {
    page.events.push("client");
    return page.recording?.client;
  },
}));

vi.mock("@/features/settings/currentCountries", async () => {
  const { readCountries } = await import("@/features/settings/countries");
  return {
    currentCountries: () => {
      page.events.push("countries");
      return readCountries(page.recording?.client as never);
    },
  };
});

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
}));

// Review's narrow reads are pinned by its own tests; here only the order counts.
vi.mock("@/features/review/loadReviewInbox", () => ({
  loadReviewInbox: async (_month: string, countries: unknown) => {
    page.events.push(
      countries instanceof Promise ? "review reads, countries running" : "review reads",
    );
    return null;
  },
}));

vi.mock("@/features/rules/loadRulesScreen", () => ({
  loadRulesScreen: async (_client: unknown, _month: string, countries: unknown) => {
    page.events.push(
      countries instanceof Promise ? "rules reads, countries running" : "rules reads",
    );
    return null;
  },
}));

function setUp(countries: Countries) {
  const recording = recordingClient({
    ...screenTables(SEED),
    settings: [{ countries }],
    trips: [{ id: TRIP, name: "Lake Weekend" }],
  });
  page.recording = recording;
  page.events = [];
  return recording;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${CURRENT}-15T12:00:00Z`));
});

afterEach(() => {
  vi.useRealTimers();
});

const searchParams = (params: Record<string, string>) => Promise.resolve(params);

const TRIP = "11111111-2222-4333-8444-555555555555";

const PAGES = [
  ["Overview", () => OverviewPage({ searchParams: searchParams({}) })],
  ["Budget", () => BudgetPage({ searchParams: searchParams({ view: "germany" }) })],
  ["Transactions", () => TransactionsPage({ searchParams: searchParams({}) })],
  [
    "Accounts",
    () => AccountsPage({ searchParams: searchParams({ account: "acct-card" }) }),
  ],
  ["Recurring", () => RecurringPage({ searchParams: searchParams({ view: "germany" }) })],
  ["Trips", () => TripsPage()],
  ["Trip", () => TripPage({ params: Promise.resolve({ id: TRIP }) })],
] as const;

describe("an app page", () => {
  it.each([...PAGES, ["Review", () => ReviewPage({ searchParams: searchParams({}) })], ["Rules", () => RulesPage()], ["Settings", () => SettingsPage()]] as const)(
    "%s checks the session first, on its own, before any read starts",
    async (_name, render) => {
      setUp("us-and-germany");

      await render();

      expect(page.events.slice(0, 2)).toEqual(["session start", "session done"]);
      expect(page.events.length).toBeGreaterThan(2);
    },
  );

  it.each(["us-only", "us-and-germany"] as const)(
    "reads the countries setting alongside the screen's reads, one round trip after the session, for %s",
    async (countries) => {
      for (const [name, render] of PAGES) {
        const recording = setUp(countries);

        await render();

        const settings = recording.requests.filter(({ table }) => table === "settings");
        expect(settings.map(({ wave }) => wave), name).toEqual([1]);
        // Before, the settings read was a round trip of its own: 2.
        expect(recording.serialRoundTrips(), name).toBe(1);
      }
    },
  );

  it.each(["us-only", "us-and-germany"] as const)(
    "Settings reads the categories, the savings balances and the countries setting in one round trip, for %s",
    async (countries) => {
      const recording = setUp(countries);

      const { props } = (await SettingsPage()) as {
        props: {
          categories: unknown[] | null;
          savings: { accounts: { name: string }[] } | null;
          countries: Countries | null;
        };
      };

      expect(page.events.slice(0, 2)).toEqual(["session start", "session done"]);
      expect(props.countries).toBe(countries);
      expect(props.categories).toHaveLength(screenTables(SEED).categories.length);
      expect(props.savings?.accounts.map(({ name }) => name)).toEqual(
        countries === "us-only"
          ? ["Sandbox Savings"]
          : ["Sandbox Savings", "Sandbox Commerzbank Savings"],
      );
      // Was 2: the categories, then the setting.
      expect(recording.serialRoundTrips()).toBe(1);
      expect(recording.requests.map(({ table }) => table).sort()).toEqual([
        "accounts",
        "categories",
        "savings_balances",
        "settings",
        "transactions",
      ]);
    },
  );

  it("Settings still fails on a failed settings read, after the categories are read", async () => {
    const recording = recordingClient(
      { ...screenTables(SEED), settings: [{ countries: "us-only" }] },
      { failingTable: "settings" },
    );
    page.recording = recording;
    page.events = [];

    await expect(SettingsPage()).rejects.toMatchObject({ code: "read-settings" });
  });

  it.each([...PAGES, ["Settings", () => SettingsPage()]] as const)(
    "%s stops on a failed settings read, so it's reported, and never says it can't be shown",
    async (_name, render) => {
      page.recording = recordingClient(
        { ...screenTables(SEED), settings: [{ countries: "us-only" }] },
        { failingTable: "settings" },
      );

      await expect(render()).rejects.toMatchObject({ name: "DatabaseError", code: "read-settings" });
    },
  );

  it("starts Review's reads with the countries setting still running", async () => {
    setUp("us-and-germany");

    await ReviewPage({ searchParams: searchParams({}) });

    expect(page.events).toContain("review reads, countries running");
  });

  it("starts Rules' reads with the countries setting still running", async () => {
    setUp("us-only");

    await RulesPage();

    expect(page.events).toContain("rules reads, countries running");
  });

  it.each(["us-only", "us-and-germany"] as const)(
    "gives Overview and Budget every view the owner has, for %s",
    async (countries) => {
      for (const render of [
        () => OverviewPage({ searchParams: searchParams({ view: "combined" }) }),
        () => BudgetPage({ searchParams: searchParams({ view: "combined" }) }),
      ]) {
        setUp(countries);

        const { props } = (await render()) as {
          props: { view: string; views: string[]; screens: Record<string, unknown> };
        };

        const views = countries === "us-only" ? ["us"] : ["us", "germany", "combined"];
        expect(props.views).toEqual(views);
        expect(Object.keys(props.screens)).toEqual(views);
        // US Only has no Combined, so an old Combined address shows the US.
        expect(props.view).toBe(countries === "us-only" ? "us" : "combined");
      }
    },
  );

  it.each([
    ["us-only", ["us"], "us"],
    ["us-and-germany", ["us", "germany", "combined"], "combined"],
  ] as const)("gives Recurring every view the owner has, for %s", async (countries, views, view) => {
    setUp(countries);

    const { props } = (await RecurringPage({ searchParams: searchParams({ view: "combined" }) })) as {
      props: { view: string; page: { views: string[]; screens: { view: string }[] | null } };
    };

    expect(props.page.views).toEqual(views);
    expect(props.page.screens?.map((screen) => screen.view)).toEqual(views);
    expect(props.view).toBe(view);
  });
});
