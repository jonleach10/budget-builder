import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { SavingsAccountLine, SavingsSectionData } from "./savingsLines";
import { SavingsSection } from "./SavingsSection";

const CHASE: SavingsAccountLine = {
  id: "acct-us",
  name: "Chase Savings",
  detail: "Ending 4821 · USD",
  balance: { value: "$16,742.18", source: "From the bank, Oct 31" },
  entries: [],
};
const GERMAN: SavingsAccountLine = {
  id: "acct-de",
  name: "Commerzbank Savings",
  detail: "Ending 3307 · EUR",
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

const render = (savings: SavingsSectionData | null) =>
  renderToStaticMarkup(createElement(SavingsSection, { savings }));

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
      "Commerzbank Savings",
      "Ending 3307 · EUR",
      "€9,612.40",
      "From your entry on Oct 1, plus 6 rows",
      "Balances You Entered",
      "Oct 1",
      "€9,850.00",
      "Mar 31",
      "€7,204.15",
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
    ]);
  });

  it("has only what it says when there are no savings accounts", () => {
    const html = render({ hint: "No accounts are marked.", accounts: [] });

    expect(textOf(html)).toEqual(["Savings Balances", "No accounts are marked."]);
    expect(html).not.toContain("<ul");
  });

  it("only reads: nothing in it can be pressed or filled in yet", () => {
    expect(render({ hint: "A hint.", accounts: [CHASE, GERMAN] })).not.toMatch(
      /<(button|a|input|form)\b/,
    );
  });
});
