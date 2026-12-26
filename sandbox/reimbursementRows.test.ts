import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { loadBudgetViews, loadOverviewViews } from "@/features/budget/loadScreens";
import { importStatements } from "@/features/import/importStatements";
import { ignoreReports } from "@/features/monitoring/__fixtures__/fakeReporter";
import { loadTransactionsScreen } from "@/features/transactions/loadTransactions";
import { databaseClient } from "../supabase/tests/databaseClient";
import { createTestDatabase, OWNER } from "../supabase/tests/harness";
import { fakeRates } from "./fakeRates.ts";
import {
  decideReimbursements,
  reimbursementMonths,
  reimbursementStatements,
} from "./reimbursementRows.ts";

/** The seed's dinners and what friends paid back, through the real import and function. */

const TODAY = "2026-11-15";

const session = vi.hoisted(() => ({ client: null as unknown as SupabaseClient }));

vi.mock("@/features/auth/requireSession", () => ({
  serverClient: async () => session.client,
}));

beforeAll(async () => {
  const db = await createTestDatabase();
  await db.exec(`
    insert into public.accounts (user_id, name, last_four, format, currency, country, is_savings)
      values ('${OWNER.id}', 'Sandbox Savings', '4444', 'chase-bank', 'USD', 'US', true)`);
  session.client = databaseClient(db);

  const imported = await importStatements({
    files: reimbursementStatements(TODAY).map(({ name, text }) => new File([text], name)),
    client: session.client,
    fetch: fakeRates,
    report: ignoreReports,
    today: TODAY,
  });
  expect(imported).toMatchObject({ ok: true, summary: { newRows: 8 } });
  await decideReimbursements(session.client, OWNER.categoryId);
}, 60_000);

const months = reimbursementMonths(TODAY);

describe("the seed's reimbursements", () => {
  it("are in two months before the 12 that the trend and Rules' share cover", () => {
    expect(months).toEqual({ paid: "2025-09", after: "2025-10" });
  });

  it("leave $218.50 of the dinners' month, and $65.00 of income the month after", async () => {
    const budget = (await loadBudgetViews(months.paid)).screens.us;
    const overview = (await loadOverviewViews(months.after, "2026-11")).screens.us;

    expect(budget).toMatchObject({ totals: { spent: "$218.50" } });
    expect(overview).toMatchObject({
      spent: "$0.00",
      income: "$65.00",
      incomeHint: "Includes $65.00 left over from reimbursements",
    });
  });

  it("leave no row to review", async () => {
    for (const month of [months.paid, months.after]) {
      const screen = await loadTransactionsScreen(month, "us-and-germany");
      expect(screen?.lines).toHaveLength(4);
      expect(screen?.lines.filter(({ needsReview }) => needsReview)).toEqual([]);
    }
  });
});
