import { describe, expect, it } from "vitest";
import type { BudgetView } from "@/features/budget/screenParams";
import type { SavingsRow } from "./balancesAt";
import { newestRowsText } from "./newestRows";
import type { NamedSavingsData } from "./savingsChart";

/** Every account, date and amount here is made up. */

const CHASE = { id: "acct-us", name: "Chase Savings", country: "US", currency: "USD" } as const;
const GERMAN = { id: "acct-de", name: "Commerzbank Savings", country: "DE", currency: "EUR" } as const;

const row = (accountId: string, postedOn: string): SavingsRow => ({
  accountId,
  postedOn,
  amountMinor: 100,
  baseMinor: 100,
  balanceMinor: null,
});

/** What's said of October, seen in November 2026 unless the test says when. */
function said(
  view: BudgetView,
  rows: readonly SavingsRow[],
  { accounts = [CHASE, GERMAN] as NamedSavingsData["accounts"], month = "2026-10", current = "2026-11" } = {},
) {
  return newestRowsText({ month, view }, current, { accounts, rows, entries: [] });
}

describe("what Money Saved says of the savings accounts' rows", () => {
  it("names an account whose newest row is before the month's last day, with its date", () => {
    const rows = [row(CHASE.id, "2026-09-30"), row(CHASE.id, "2026-10-27"), row(CHASE.id, "2026-08-01")];

    expect(said("us", rows)).toBe("Chase Savings has no rows after Oct 27.");
  });

  it("says the same of an account that's been quiet for months, or isn't imported", () => {
    expect(said("us", [row(CHASE.id, "2026-07-02")])).toBe("Chase Savings has no rows after Jul 2.");
    expect(said("us", [row(CHASE.id, "2025-12-31")])).toBe(
      "Chase Savings has no rows after Dec 31, 2025.",
    );
  });

  it("names an account with no rows at all", () => {
    expect(said("us", [])).toBe("Chase Savings has no rows yet.");
  });

  it.each([
    ["on the month's last day", "2026-10-31"],
    ["after it", "2026-11-02"],
  ])("says nothing with a row %s", (_when, postedOn) => {
    expect(said("us", [row(CHASE.id, postedOn)])).toBeNull();
  });

  it("says how far the rows go in the month in progress", () => {
    const rows = [row(CHASE.id, "2026-11-03")];

    expect(said("us", rows, { month: "2026-11" })).toBe("Chase Savings has no rows after Nov 3.");
  });

  it("names each account in Combined that needs it, and only the view's own elsewhere", () => {
    const rows = [row(CHASE.id, "2026-10-27")];

    expect(said("combined", rows)).toBe(
      "Chase Savings has no rows after Oct 27. Commerzbank Savings has no rows yet.",
    );
    expect(said("combined", [...rows, row(GERMAN.id, "2026-11-01")])).toBe(
      "Chase Savings has no rows after Oct 27.",
    );
    expect(said("us", rows)).not.toContain("Commerzbank");
    expect(said("germany", rows)).toBe("Commerzbank Savings has no rows yet.");
  });

  it("says nothing with no savings account in the view", () => {
    expect(said("us", [], { accounts: [GERMAN] })).toBeNull();
    expect(said("combined", [], { accounts: [] })).toBeNull();
  });
});
