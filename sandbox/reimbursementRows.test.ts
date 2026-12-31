import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { loadBudgetViews, loadOverviewViews } from "@/features/budget/loadScreens";
import { importStatements } from "@/features/import/importStatements";
import { ignoreReports } from "@/features/monitoring/__fixtures__/fakeReporter";
import { loadTransactionsScreen } from "@/features/transactions/loadTransactions";
import { databaseClient } from "../supabase/tests/databaseClient";
import { createTestDatabase, OWNER } from "../supabase/tests/harness";
import { fakeRates } from "./fakeRates.ts";
import { monthsAgo } from "./flows/ownerRows.ts";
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

  describe("near the end of a month, in a time zone where it's another month in UTC", () => {
    afterEach(() => {
      vi.useRealTimers();
      vi.unstubAllEnvs();
    });

    it.each([
      ["Europe/Berlin", "2026-12-31T23:30:00Z", "2027-01-01", "2025-11", "2025-12"],
      ["America/New_York", "2026-12-01T03:00:00Z", "2026-11-30", "2025-09", "2025-10"],
    ])("are where the flows look for them, in %s", (zone, now, today, paid, after) => {
      vi.stubEnv("TZ", zone);
      vi.useFakeTimers({ toFake: ["Date"], now: new Date(now) });

      // As seed.setup.ts takes today.
      const seeded = new Date().toLocaleDateString("en-CA");
      expect(seeded).toBe(today);
      expect(reimbursementMonths(seeded)).toEqual({ paid, after });
      expect([monthsAgo(14), monthsAgo(13)]).toEqual([paid, after]);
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
