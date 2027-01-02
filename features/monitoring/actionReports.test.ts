import { beforeEach, describe, expect, it, vi } from "vitest";
import * as accountActions from "@/features/accounts/accountActions";
import { serverClient } from "@/features/auth/requireSession";
import * as budgetActions from "@/features/budget/actions";
import * as reimbursementActions from "@/features/reimbursements/actions";
import * as reviewActions from "@/features/review/actions";
import * as ruleActions from "@/features/rules/actions";
import type { RuleForm } from "@/features/rules/rules";
import * as categoryActions from "@/features/settings/actions";
import * as countriesActions from "@/features/settings/countriesActions";
import * as savingsActions from "@/features/savings/actions";
import * as splitActions from "@/features/splits/actions";
import * as transactionActions from "@/features/transactions/actions";
import * as tripActions from "@/features/trips/actions";
import * as bulkTripActions from "@/features/trips/bulkTripActions";
import type { RowEdit } from "@/features/transactions/rowEdits";
import { REFUSED, replyingClient, type CannedReply } from "@/lib/__fixtures__/replyingClient";
import { expectReports } from "./__fixtures__/expectReports";
import { takeReports } from "./__fixtures__/reportsByRoute";

/**
 * Every server action but the import's, with a database that refuses each
 * request, then with what the owner can mistype. Each store's own test covers
 * its other requests.
 */

vi.mock("@/features/auth/requireSession", () => ({
  requireSession: vi.fn(),
  serverClient: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/features/monitoring/report", () => import("@/features/monitoring/__fixtures__/reportsByRoute"));

const ACTIONS = {
  ...accountActions,
  ...budgetActions,
  ...bulkTripActions,
  ...categoryActions,
  ...countriesActions,
  ...reimbursementActions,
  ...reviewActions,
  ...ruleActions,
  ...savingsActions,
  ...splitActions,
  ...transactionActions,
  ...tripActions,
};

const ROW = "11111111-2222-4333-8444-555555555555";
const OTHER_ROW = "11111111-2222-4333-8444-666666666666";
const RULE: RuleForm = { matchOn: "descriptionStartsWith", value: "SAMPLE REWE", type: "income", categoryId: "" };
const ACCOUNT = { kind: "chase-checking", name: "SAMPLE REWE", lastFour: "1111" };
const PART = { storedId: null, amountMinor: -500, type: "personal", categoryId: null, name: "SAMPLE REWE" } as const;
const BALANCE = { on: "2026-10-31", amountMinor: 1250 };
const UNDO = {
  ruleId: "rule-1",
  created: true,
  type: "income",
  categoryId: null,
  fromNoType: [ROW],
  fromSpending: [],
} as const;

type Case = [name: keyof typeof ACTIONS, act: () => Promise<unknown>, route: string, codes: string[]];

const REFUSALS: Case[] = [
  ["addAccountAction", () => ACTIONS.addAccountAction(ACCOUNT), "/accounts", ["read-settings"]],
  ["renameAccountAction", () => ACTIONS.renameAccountAction("acct-1", "SAMPLE REWE"), "/accounts", ["read-accounts"]],
  ["saveBudgetAction", () => ACTIONS.saveBudgetAction("2026-10", "US", { "cat-1": "12.50" }, {}), "/budget", ["read-budget-amounts"]],
  // It reads both months.
  [
    "copyMonthAction",
    () => ACTIONS.copyMonthAction("2026-09", "2026-10", "US"),
    "/budget",
    ["read-budget-amounts", "read-budget-amounts"],
  ],
  ["addCategoryAction", () => ACTIONS.addCategoryAction("SAMPLE REWE"), "/settings", ["read-categories"]],
  ["renameCategoryAction", () => ACTIONS.renameCategoryAction("cat-1", "SAMPLE REWE"), "/settings", ["read-categories"]],
  ["moveCategoryAction", () => ACTIONS.moveCategoryAction("cat-1", "up"), "/settings", ["read-categories"]],
  ["deleteCategoryAction", () => ACTIONS.deleteCategoryAction("cat-1"), "/settings", ["read-categories"]],
  ["chooseCountriesAction", () => ACTIONS.chooseCountriesAction("us-only"), "/settings", ["save-countries"]],
  ["addRuleAction", () => ACTIONS.addRuleAction(RULE), "/rules", ["read-rules"]],
  ["editRuleAction", () => ACTIONS.editRuleAction("rule-1", RULE), "/rules", ["read-rules"]],
  ["moveRuleAction", () => ACTIONS.moveRuleAction("rule-1", "up"), "/rules", ["read-rules"]],
  ["deleteRuleAction", () => ACTIONS.deleteRuleAction("rule-1"), "/rules", ["delete-rule"]],
  ["editRowAction", () => ACTIONS.editRowAction(ROW, { label: "SAMPLE REWE" }), "/transactions", ["read-row"]],
  ["loadPaymentsAction", () => ACTIONS.loadPaymentsAction(ROW), "/transactions", ["read-row"]],
  ["saveReimbursementAction", () => ACTIONS.saveReimbursementAction(ROW, { links: [] }), "/transactions", ["set-reimbursement"]],
  ["saveSplitAction", () => ACTIONS.saveSplitAction(ROW, { parts: [PART, PART], shown: null }), "/transactions", ["read-row"]],
  ["removeSplitAction", () => ACTIONS.removeSplitAction(ROW, [OTHER_ROW]), "/transactions", ["read-row"]],
  ["enterBalanceAction", () => ACTIONS.enterBalanceAction({ accountId: ROW, balance: BALANCE, replaces: null }), "/settings", ["read-savings-balances"]],
  ["correctBalanceAction", () => ACTIONS.correctBalanceAction({ id: ROW, ...BALANCE }, { ...BALANCE, amountMinor: 1 }), "/settings", ["read-savings-balances"]],
  ["deleteBalanceAction", () => ACTIONS.deleteBalanceAction({ id: ROW, ...BALANCE }), "/settings", ["read-savings-balances"]],
  ["createTripAction", () => ACTIONS.createTripAction(ROW, "SAMPLE REWE"), "/trips", ["read-trips"]],
  ["renameTripAction", () => ACTIONS.renameTripAction(ROW, "SAMPLE REWE"), "/trips/[id]", ["read-trips"]],
  // It counts the rows that would leave the trip beside reading the trips.
  ["deleteTripAction", () => ACTIONS.deleteTripAction(ROW, 0), "/trips/[id]", ["read-trips", "read-trip-rows"]],
  ["addTripCategoryAction", () => ACTIONS.addTripCategoryAction(ROW, { name: "SAMPLE REWE", planned: "12.50" }), "/trips/[id]", ["read-trip-categories"]],
  ["renameTripCategoryAction", () => ACTIONS.renameTripCategoryAction(ROW, { id: OTHER_ROW, name: "SAMPLE REWE" }), "/trips/[id]", ["read-trip-categories"]],
  ["orderTripCategoriesAction", () => ACTIONS.orderTripCategoriesAction(ROW, [OTHER_ROW]), "/trips/[id]", ["read-trip-categories"]],
  ["deleteTripCategoryAction", () => ACTIONS.deleteTripCategoryAction(ROW, { id: OTHER_ROW, shownTransactions: 0, shownPlannedMinor: null }), "/trips/[id]", ["read-trip-categories", "read-trip-rows"]],
  ["savePlannedAmountsAction", () => ACTIONS.savePlannedAmountsAction(ROW, { [OTHER_ROW]: "12.50" }), "/trips/[id]", ["change-trip-category"]],
  // It reads seven things at once, and the first to fail is named.
  ["loadRowsForTripAction", () => ACTIONS.loadRowsForTripAction([ROW]), "/transactions", ["read-accounts"]],
  ["addRowsToTripAction", () => ACTIONS.addRowsToTripAction([{ id: ROW, trip: null }], { tripId: OTHER_ROW, tripCategoryId: null }), "/transactions", ["add-trip-rows"]],
  // The rules are read beside the write, for the offer.
  ["acceptGroupAction", () => ACTIONS.acceptGroupAction([ROW], { type: "income" }), "/review", ["read-rules", "change-review-rows"]],
  ["labelGroupAction", () => ACTIONS.labelGroupAction([ROW], "SAMPLE REWE"), "/review", ["change-review-rows"]],
  ["confirmTransferAction", () => ACTIONS.confirmTransferAction([ROW, OTHER_ROW]), "/review", ["read-transfer-rows"]],
  // These read the rules, and the rows with their accounts and settings, at once. One of the second lot is named.
  ["addRuleFromInboxAction", () => ACTIONS.addRuleFromInboxAction(RULE, ROW, true), "/review", ["read-rules", "read-accounts"]],
  ["sortByRuleAction", () => ACTIONS.sortByRuleAction("rule-1", false), "/review", ["read-rules", "read-accounts"]],
  ["undoRuleSortAction", () => ACTIONS.undoRuleSortAction({ ...UNDO, fromNoType: [ROW], fromSpending: [] }), "/review", ["read-rules", "read-accounts"]],
];

function useDatabase(reply: CannedReply): void {
  vi.mocked(serverClient).mockResolvedValue(
    replyingClient(reply) as Awaited<ReturnType<typeof serverClient>>,
  );
}

beforeEach(() => {
  takeReports();
});

describe("a server action whose request the database refuses", () => {
  it("is each one there is", () => {
    expect(REFUSALS.map(([name]) => name).sort()).toEqual(Object.keys(ACTIONS).sort());
  });

  it.each(REFUSALS)("%s reports it by name, for its own screen", async (_name, act, route, codes) => {
    useDatabase(REFUSED);

    const result = await act();

    expect(JSON.stringify(result)).not.toMatch(/SAMPLE|12\.50/);
    const { routes, reported } = takeReports();
    expect(routes).toEqual([route]);
    expectReports(reported, codes);
  });
});

describe("what the owner can put right", () => {
  const STORED = [{ id: "cat-1", name: "Groceries", position: 0, last_four: "1111", format: "chase-bank" }];

  it.each<[string, () => Promise<unknown>, string]>([
    ["an amount that isn't one", () => ACTIONS.saveBudgetAction("2026-10", "US", { "cat-1": "twelve" }, {}), "Correct the highlighted amounts"],
    ["a category with no name", () => ACTIONS.addCategoryAction(" "), "Enter a category name."],
    ["a category name that's taken", () => ACTIONS.addCategoryAction("Groceries"), "already"],
    ["an account with no name", () => ACTIONS.renameAccountAction("cat-1", " "), "Enter an account name."],
    ["a rule with nothing to match", () => ACTIONS.addRuleAction({ ...RULE, value: " " }), "Enter"],
    ["a label that isn't text", () => ACTIONS.labelGroupAction([ROW], 5 as unknown as string), "weren't saved"],
    ["a row's label that isn't text", () => ACTIONS.editRowAction(ROW, { label: 5 } as unknown as RowEdit), "wasn't saved"],
    ["countries that aren't a choice", () => ACTIONS.chooseCountriesAction("mars"), "Choose US Only"],
    ["a category that's gone", () => ACTIONS.renameCategoryAction("cat-9", "Pets"), "no longer exists"],
  ])("isn't reported: %s", async (_what, act, said) => {
    useDatabase({ data: STORED });

    const result = (await act()) as { ok: boolean; message: string };

    expect(result.ok).toBe(false);
    expect(result.message).toContain(said);
    expect(takeReports().reported).toEqual([]);
  });
});
