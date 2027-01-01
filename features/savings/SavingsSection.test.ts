import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { BalanceActions } from "./BalanceDialogs";
import type { SavingsAccountLine, SavingsSectionData } from "./savingsLines";
import { SavingsSection } from "./SavingsSection";

const CHASE: SavingsAccountLine = {
  id: "acct-us",
  name: "Chase Savings",
  detail: "Ending 4821 · USD",
  currency: "USD",
  bankGives: true,
  balance: { value: "$16,742.18", source: "From the bank, Oct 31" },
  entries: [],
};
const GERMAN: SavingsAccountLine = {
  id: "acct-de",
  name: "Commerzbank Savings",
  detail: "Ending 3307 · EUR",
  currency: "EUR",
  bankGives: false,
  balance: { value: "€9,612.40", source: "From your entry on Oct 1, plus 6 rows" },
  entries: [
    ["2026-10-01", "Oct 1", 985_000, "€9,850.00"] as const,
    ["2026-03-31", "Mar 31", 720_415, "€7,204.15"] as const,
  ].map(([on, dateText, minor, amountText]) => ({
    id: `entry-${on}`,
    on,
    amount: { minor, currency: "EUR" },
    dateText,
    amountText,
  })),
};

const ACTIONS: BalanceActions = { enter: vi.fn(), correct: vi.fn(), remove: vi.fn() };

const render = (savings: SavingsSectionData | null) =>
  renderToStaticMarkup(createElement(SavingsSection, { savings, actions: ACTIONS }));

/** The text a reader meets, in order, one piece for each element. */
const textOf = (html: string) => html.split(/<[^>]*>/).filter(Boolean);

describe("SavingsSection", () => {
  it("gives each account its name, detail, balance and source, and its entries under it", () => {
    expect(textOf(render({ hint: "A hint.", accounts: [CHASE, GERMAN] }))).toEqual([
      "Savings Balances",
      "A hint.",
      "Chase Savings",
      "Ending 4821 · USD",
      "$16,742.18",
      "From the bank, Oct 31",
      "Enter Balance",
      "Commerzbank Savings",
      "Ending 3307 · EUR",
      "€9,612.40",
      "From your entry on Oct 1, plus 6 rows",
      "Enter Balance",
      "Balances You Entered",
      "Oct 1",
      "€9,850.00",
      "Edit",
      "Mar 31",
      "€7,204.15",
      "Edit",
    ]);
  });

  it("names the list of entries by its account", () => {
    const html = render({ hint: "A hint.", accounts: [CHASE, GERMAN] });

    expect(html).toContain('<ul aria-label="Balances entered for Commerzbank Savings"');
    expect(html).not.toContain("Balances entered for Chase Savings");
  });

  it("says how to start when an account has no balance", () => {
    const html = render({ hint: "A hint.", accounts: [{ ...GERMAN, balance: null, entries: [] }] });

    expect(textOf(html).slice(4)).toEqual([
      "No balance yet",
      "Enter the balance from your banking app for any recent date.",
      "Enter Balance",
    ]);
  });

  it("has only what it says when there are no savings accounts", () => {
    const html = render({ hint: "No accounts are marked.", accounts: [] });

    expect(textOf(html)).toEqual(["Savings Balances", "No accounts are marked."]);
    expect(html).not.toContain("<ul");
  });

  it("names each button by its account or its entry's day", () => {
    const html = render({ hint: "A hint.", accounts: [CHASE, GERMAN] });
    const labels = [...html.matchAll(/<button[^>]*aria-label="([^"]+)"/g)].map(([, label]) => label);

    // Edit is a pencil on a phone and a word on a desktop, so each has two.
    expect(labels).toEqual([
      "Enter Balance for Chase Savings",
      "Enter Balance for Commerzbank Savings",
      "Edit the Oct 1 balance",
      "Edit the Oct 1 balance",
      "Delete the Oct 1 balance",
      "Edit the Mar 31 balance",
      "Edit the Mar 31 balance",
      "Delete the Mar 31 balance",
    ]);
  });

  it("offers nothing to change when it couldn't be read", () => {
    expect(render(null)).not.toMatch(/<(button|input|form)\b/);
  });
});
