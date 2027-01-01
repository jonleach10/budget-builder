import { describe, expect, it } from "vitest";
import type { SavingsEntry, SavingsRow } from "./balancesAt";
import { buildSavingsSection } from "./savingsLines";
import type { NamedSavingsAccount } from "./savingsStore";

/** Every account, date and amount here is made up. */

const TODAY = "2026-11-08";

const CHASE: NamedSavingsAccount = {
  id: "acct-us",
  name: "Chase Savings",
  last_four: "4821",
  country: "US",
  currency: "USD",
};
const GERMAN: NamedSavingsAccount = {
  id: "acct-de",
  name: "Commerzbank Savings",
  last_four: "3307",
  country: "DE",
  currency: "EUR",
};

const row = (
  { id }: NamedSavingsAccount,
  postedOn: string,
  amountMinor: number,
  balanceMinor: number | null = null,
): SavingsRow => ({ accountId: id, postedOn, amountMinor, baseMinor: amountMinor, balanceMinor });

const entry = ({ id }: NamedSavingsAccount, on: string, amountMinor: number): SavingsEntry => ({
  id: `entry-${on}`,
  accountId: id,
  on,
  amountMinor,
});

const DATA = {
  // As the store reads them, in the order of their IDs.
  accounts: [GERMAN, CHASE],
  rows: [
    row(CHASE, "2026-10-31", 312, 1_674_218),
    row(GERMAN, "2026-10-12", -30_000),
    row(GERMAN, "2026-11-04", 6_240),
  ],
  entries: [
    entry(GERMAN, "2025-12-31", 611_892),
    entry(GERMAN, "2026-10-01", 985_000),
    entry(GERMAN, "2026-03-31", 720_415),
  ],
};

describe("buildSavingsSection", () => {
  it("gives each account its name, digits, currency, balance today and source, US first", () => {
    const { accounts } = buildSavingsSection(DATA, "us-and-germany", TODAY);

    expect(accounts.map(({ name, detail, balance }) => [name, detail, balance])).toEqual([
      [
        "Chase Savings",
        "Ending 4821 · USD",
        { value: "$16,742.18", source: "From the bank, Oct 31" },
      ],
      [
        "Commerzbank Savings",
        "Ending 3307 · EUR",
        { value: "€9,612.40", source: "From your entry on Oct 1, plus 2 rows" },
      ],
    ]);
  });

  it("says which accounts the bank gives a balance for, and each one's currency", () => {
    const { accounts } = buildSavingsSection(DATA, "us-and-germany", TODAY);

    expect(accounts.map(({ currency, bankGives }) => [currency, bankGives])).toEqual([
      ["USD", true],
      ["EUR", false],
    ]);
  });

  it("lists an account's entries newest first, with the year when it isn't this one", () => {
    const { accounts } = buildSavingsSection(DATA, "us-and-germany", TODAY);

    expect(accounts[0].entries).toEqual([]);
    expect(accounts[1].entries).toEqual([
      {
        id: "entry-2026-10-01",
        on: "2026-10-01",
        amount: { minor: 985_000, currency: "EUR" },
        dateText: "Oct 1",
        amountText: "€9,850.00",
      },
      expect.objectContaining({ dateText: "Mar 31", amountText: "€7,204.15" }),
      expect.objectContaining({ dateText: "Dec 31, 2025", amountText: "€6,118.92" }),
    ]);
  });

  it.each([
    ["no rows", [], "From your entry on Oct 1"],
    ["one row", DATA.rows.slice(0, 2), "From your entry on Oct 1, plus 1 row"],
  ])("says how many rows came after an entry, with %s", (_count, rows, source) => {
    const section = buildSavingsSection({ ...DATA, rows }, "us-and-germany", TODAY);

    expect(section.accounts[1].balance?.source).toBe(source);
  });

  it("counts an entry from the owner's own today, when the server is still on yesterday", () => {
    const entries = [entry(GERMAN, "2026-11-09", 900_000)];
    const rows = [...DATA.rows, row(GERMAN, "2026-11-09", 100)];

    expect(
      buildSavingsSection({ ...DATA, rows, entries }, "us-and-germany", TODAY).accounts[1].balance,
    ).toEqual({ value: "€9,000.00", source: "From your entry on Nov 9" });
  });

  it("has no balance for an account with neither the bank's nor an entry", () => {
    const { hint, accounts } = buildSavingsSection(
      { ...DATA, entries: [] },
      "us-and-germany",
      TODAY,
    );

    expect(accounts[1]).toMatchObject({ balance: null, entries: [] });
    expect(hint).toMatch(/^Commerzbank files have no balance, so enter one for a date\./);
  });

  it.each(["us-and-germany", "us-only"] as const)(
    "says so when no account is marked as savings, for %s",
    (countries) => {
      expect(buildSavingsSection({ ...DATA, accounts: [] }, countries, TODAY)).toEqual({
        hint: "No accounts are marked as savings accounts, so there's no balance to show.",
        accounts: [],
      });
    },
  );

  it("with US Only, has the Chase account alone and no trace of Germany", () => {
    const section = buildSavingsSection(DATA, "us-only", TODAY);

    expect(section.accounts.map(({ name }) => name)).toEqual(["Chase Savings"]);
    expect(JSON.stringify(section)).not.toMatch(/German|Commerzbank|EUR|€|3307|acct-de/);
    // A German account alone is the same as none.
    expect(buildSavingsSection({ ...DATA, accounts: [GERMAN] }, "us-only", TODAY).accounts).toEqual([]);
  });
});
