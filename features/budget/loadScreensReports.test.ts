import { beforeEach, describe, expect, it, vi } from "vitest";
import { expectReports } from "@/features/monitoring/__fixtures__/expectReports";
import { fakeReporter } from "@/features/monitoring/__fixtures__/fakeReporter";
import { takeReports } from "@/features/monitoring/__fixtures__/reportsByRoute";
import { recordingClient, type RecordingOptions, type Tables } from "@/lib/__fixtures__/recordingClient";
import { ReimbursementError } from "@/features/reimbursements/errors";
import { SplitError } from "@/features/splits/errors";
import { DatabaseError } from "@/lib/databaseError";
import { MoneyError } from "@/lib/money";
import { ReadRowsError } from "@/lib/readAllRows";
import { CURRENT, SEED, screenTables } from "./__fixtures__/screenTables";
import { BudgetError } from "./errors";
import { loadBudgetViews, loadOverviewViews } from "./loadScreens";
import { orNull } from "./readScreens";

/** What Overview and Budget report when a read fails. What they show then is loadScreens.test.ts's to check. */

const session = vi.hoisted(() => ({ client: null as unknown }));

vi.mock("@/features/auth/requireSession", () => ({
  serverClient: async () => session.client,
}));
vi.mock("@/features/monitoring/report", () => import("@/features/monitoring/__fixtures__/reportsByRoute"));

function failOn(options: RecordingOptions, tables: Tables = screenTables(SEED)): void {
  session.client = recordingClient(tables, options).client;
}

beforeEach(() => {
  takeReports();
});

describe("orNull", () => {
  it.each([
    ["a failed read", new ReadRowsError("read-rules")],
    ["a budget that can't be worked out", new BudgetError("invalid-month")],
    ["an amount out of range", new MoneyError("out-of-range")],
    ["links that add up to more than a payment", new ReimbursementError("payment-overfilled")],
    ["a split whose parts don't add up", new SplitError("bad-split")],
  ])("reports %s, and gives null", async (_what, failure) => {
    const { report, reported } = fakeReporter();

    expect(await orNull(() => Promise.reject(failure), report)).toBeNull();
    expect(reported).toEqual([failure]);
  });

  it.each([
    ["an error nobody expected", new TypeError("x")],
    ["a failed settings read, which stops the page", new DatabaseError("read-settings")],
  ])("throws %s again and leaves it to Next's own report, so it's sent once", async (_what, failure) => {
    const { report, reported } = fakeReporter();

    await expect(orNull(() => Promise.reject(failure), report)).rejects.toBe(failure);
    expect(reported).toEqual([]);
  });
});

describe("Overview", () => {
  it.each([
    [{ failingTable: "accounts" }, "read-accounts"],
    [{ failingTable: "categories" }, "read-categories"],
    [{ failingTable: "budget_amounts" }, "read-budget-amounts"],
    [{ failingTable: "transactions" }, "read-month-rows"],
    [{ failingFilter: "account.is_savings=eq.true" }, "read-savings-rows"],
    [{ failingTable: "savings_balances" }, "read-savings-balances"],
    // As it fails where the table isn't there yet, or was taken out again.
    [{ failingTable: "reimbursement_links" }, "read-reimbursement-links"],
    // Combined can't be shown, and the other views are.
    [{ failingTable: "fx_rates" }, "read-rates"],
  ])("reports once, by name, with %j", async (failing, code) => {
    failOn(failing);

    const { screens } = await loadOverviewViews(CURRENT, CURRENT, "us-and-germany");

    expect(screens.combined).toBeNull();
    const { routes, reported } = takeReports();
    expect(routes).toEqual(["/"]);
    expectReports(reported, [code]);
  });

  it("reports a failed look for any row at all, which only an empty trend needs", async () => {
    failOn({ failingColumns: "id" }, { ...screenTables(SEED), transactions: [] });

    const { screens } = await loadOverviewViews(CURRENT, CURRENT, "us-and-germany");

    expect(screens).toEqual({ us: null, germany: null, combined: null });
    expectReports(takeReports().reported, ["read-any-row"]);
  });
});

describe("Budget", () => {
  it.each([
    [{ failingTable: "accounts" }, "read-accounts"],
    [{ failingTable: "categories" }, "read-categories"],
    [{ failingFilter: `month=eq.${CURRENT}` }, "read-budget-amounts"],
    [{ failingFilter: "country=eq.DE" }, "read-nearest-budget-amounts"],
    [{ failingTable: "transactions" }, "read-month-rows"],
    [{ failingTable: "reimbursement_links" }, "read-reimbursement-links"],
    [{ failingTable: "fx_rates" }, "read-rates"],
  ])("reports once, by name, with %j", async (failing, code) => {
    failOn(failing);

    const { screens } = await loadBudgetViews(CURRENT, "us-and-germany");

    expect(Object.values(screens)).toContain(null);
    const { routes, reported } = takeReports();
    expect(routes).toEqual(["/budget"]);
    expectReports(reported, [code]);
  });
});

describe("nothing is reported", () => {
  it("when every read works", async () => {
    failOn({});

    await loadOverviewViews(CURRENT, CURRENT, "us-and-germany");
    await loadBudgetViews(CURRENT, "us-and-germany");

    expectReports(takeReports().reported, []);
  });

  it("when Combined has no saved rate, which its message explains", async () => {
    failOn({}, { ...screenTables(SEED), fx_rates: [] });

    const overview = await loadOverviewViews(CURRENT, CURRENT, "us-and-germany");
    const budget = await loadBudgetViews(CURRENT, "us-and-germany");

    expect(overview.screens.combined?.status).toBe("no-rate");
    expect(budget.screens.combined?.status).toBe("no-rate");
    expectReports(takeReports().reported, []);
  });

  it("when the read that fails belongs to a view US Only doesn't show", async () => {
    failOn({ failingTable: "fx_rates" });

    await loadOverviewViews(CURRENT, CURRENT, "us-only");
    await loadBudgetViews(CURRENT, "us-only");

    expectReports(takeReports().reported, []);
  });
});
