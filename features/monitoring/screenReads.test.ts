import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadAccounts } from "@/features/accounts/accountStore";
import { loadAccountScreen } from "@/features/accounts/loadAccountScreen";
import { shortcutPeriod } from "@/features/accounts/period";
import { CURRENT, SEED, TODAY, screenTables } from "@/features/budget/__fixtures__/screenTables";
import { loadRulesScreen } from "@/features/rules/loadRulesScreen";
import { loadSettingsScreen } from "@/features/settings/loadSettingsScreen";
import { loadTransactionsScreen } from "@/features/transactions/loadTransactions";
import { recordingClient, type RecordingOptions } from "@/lib/__fixtures__/recordingClient";
import { expectReports } from "./__fixtures__/expectReports";
import { takeReports } from "./__fixtures__/reportsByRoute";

/**
 * Each screen's reads, failing one at a time: the screen says it can't be shown,
 * as before, and one report names the read and the screen. Overview and Budget
 * are in loadScreensReports.test.ts, and Review in loadReviewInbox.test.ts. A
 * read added without a name shows here as a report with no code.
 */

const session = vi.hoisted(() => ({ client: null as unknown }));

vi.mock("@/features/auth/requireSession", () => ({
  serverClient: async () => session.client,
}));
vi.mock("@/features/monitoring/report", () => import("@/features/monitoring/__fixtures__/reportsByRoute"));

const TABLES = {
  ...screenTables(SEED),
  accounts: screenTables(SEED).accounts.map((account) => ({ ...account, is_savings: false })),
  rules: [{ id: "rule-1", match_on: "ppdId", value: "000111222", position: 0, type: "income", category_id: null }],
  settings: [{ countries: "us-and-germany" }],
};
const BOTH = "us-and-germany";

function clientFailing(options: RecordingOptions) {
  const { client } = recordingClient(TABLES, options);
  session.client = client;
  return client;
}

beforeEach(() => {
  takeReports();
});

describe("Accounts", () => {
  const load = () => loadAccountScreen("acct-card", shortcutPeriod("last-3-months", TODAY), TODAY, BOTH);

  it.each([
    [{ failingTable: "accounts" }, "read-accounts"],
    [{ failingTable: "categories" }, "read-categories"],
    [{ failingTable: "reimbursement_links" }, "read-reimbursement-links"],
    [{ failingFilter: "hidden=eq.false" }, "read-account-rows"],
    [{ failingColumns: "posted_on" }, "read-account-months"],
  ])("reports once, by name, with %j", async (failing, code) => {
    clientFailing(failing);

    expect(await load()).toBeNull();
    const { routes, reported } = takeReports();
    expect(routes).toEqual(["/accounts"]);
    expectReports(reported, [code]);
  });

  it("doesn't report a failed read of an account that isn't shown", async () => {
    clientFailing({ failingFilter: "account_id=eq.acct-giro" });

    const screen = await loadAccountScreen("acct-giro", { kind: "all" }, TODAY, "us-only");

    expect(screen?.status).toBe("ready");
    expectReports(takeReports().reported, []);
  });
});

describe("Transactions", () => {
  it.each([
    [{ failingTable: "accounts" }, "read-accounts"],
    [{ failingTable: "categories" }, "read-categories"],
    [{ failingTable: "transactions" }, "read-month-rows"],
    [{ failingTable: "reimbursement_links" }, "read-reimbursement-links"],
  ])("reports once, by name, with %j", async (failing, code) => {
    clientFailing(failing);

    expect(await loadTransactionsScreen(CURRENT, BOTH)).toBeNull();
    const { routes, reported } = takeReports();
    expect(routes).toEqual(["/transactions"]);
    expectReports(reported, [code]);
  });
});

describe("Rules", () => {
  it.each([
    [{ failingTable: "rules" }, "read-rules"],
    [{ failingTable: "categories" }, "read-categories"],
  ])("reports once, by name, with %j", async (failing, code) => {
    expect(await loadRulesScreen(clientFailing(failing), CURRENT, BOTH)).toBeNull();
    const { routes, reported } = takeReports();
    expect(routes).toEqual(["/rules"]);
    expectReports(reported, [code]);
  });

  it.each([
    [{ failingTable: "transactions" }, "read-share-rows"],
    [{ failingTable: "accounts" }, "read-accounts"],
  ])("reports the share's own failure, with %j", async (failing, code) => {
    const screen = await loadRulesScreen(clientFailing(failing), CURRENT, BOTH);

    expect(screen?.share).toBeNull();
    const { routes, reported } = takeReports();
    expect(routes).toEqual(["/rules"]);
    expectReports(reported, [code]);
  });
});

describe("Settings and setup", () => {
  it("reports Settings' failed categories read", async () => {
    clientFailing({ failingTable: "categories" });

    const { categories, savings } = await loadSettingsScreen(TODAY);

    expect(categories).toBeNull();
    expect(savings).not.toBeNull();
    const { routes, reported } = takeReports();
    expect(routes).toEqual(["/settings"]);
    expectReports(reported, ["read-categories"]);
  });

  it.each([
    [{ failingTable: "accounts" }, "read-accounts"],
    [{ failingTable: "transactions" }, "read-savings-rows"],
    [{ failingTable: "savings_balances" }, "read-savings-balances"],
  ])("reports Settings' failed savings read once, and keeps the categories, with %j", async (failing, code) => {
    clientFailing(failing);

    const { categories, savings } = await loadSettingsScreen(TODAY);

    expect(savings).toBeNull();
    expect(categories).not.toBeNull();
    const { routes, reported } = takeReports();
    expect(routes).toEqual(["/settings"]);
    expectReports(reported, [code]);
  });

  it("reports the setup step's failed accounts read", async () => {
    expect(await loadAccounts(clientFailing({ failingTable: "accounts" }))).toBeNull();
    const { routes, reported } = takeReports();
    expect(routes).toEqual(["/setup/accounts"]);
    expectReports(reported, ["read-accounts"]);
  });
});

it("reports nothing when every read works", async () => {
  const client = clientFailing({});

  await loadAccountScreen("acct-card", { kind: "all" }, TODAY, BOTH);
  await loadTransactionsScreen(CURRENT, BOTH);
  await loadRulesScreen(client, CURRENT, BOTH);
  await loadSettingsScreen(TODAY);
  await loadAccounts(client);

  expectReports(takeReports().reported, []);
});
