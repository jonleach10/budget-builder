import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { SavingsSectionData } from "@/features/savings/savingsLines";
import type { CategoryRow } from "./categories";
import type { Countries } from "./countries";
import { SettingsScreen, type SettingsActions } from "./SettingsScreen";

const CATEGORIES: CategoryRow[] = [
  { id: "cat-groceries", name: "Groceries", position: 0 },
  { id: "cat-dining", name: "Dining", position: 1 },
];

const SAVINGS: SavingsSectionData = {
  hint: "What the section says first.",
  accounts: [
    {
      id: "acct-us",
      name: "Chase Savings",
      detail: "Ending 4821 · USD",
      currency: "USD",
      bankGives: true,
      balance: { value: "$16,742.18", source: "From the bank, Oct 31" },
      entries: [],
    },
  ],
};

const ACTIONS: SettingsActions = {
  addCategory: vi.fn(),
  moveCategory: vi.fn(),
  renameCategory: vi.fn(),
  deleteCategory: vi.fn(),
  chooseCountries: vi.fn(),
  balances: { enter: vi.fn(), correct: vi.fn(), remove: vi.fn() },
};

function render(
  categories: readonly CategoryRow[] | null,
  countries: Countries | null = "us-and-germany",
  savings: SavingsSectionData | null = SAVINGS,
): string {
  return renderToStaticMarkup(
    createElement(SettingsScreen, { categories, savings, countries, actions: ACTIONS }),
  );
}

describe("SettingsScreen", () => {
  it("shows the countries, with a switch to US Only", () => {
    const html = render(CATEGORIES);
    const card = html.slice(html.indexOf(">Countries</h2>"));

    expect(card).toContain(">US and Germany</span>");
    expect(card).toContain("Switch to US Only...");
    expect(html).toContain("Categories are shared by the US and Germany budgets.");
  });

  it("with US Only, shows a switch to US and Germany, and no other trace of Germany", () => {
    const html = render(CATEGORIES, "us-only");
    const card = html.slice(
      html.indexOf(">Countries</h2>"),
      html.indexOf("Base Currency"),
    );

    expect(card).toContain(">US Only</span>");
    expect(card).toContain("Switch to US and Germany...");
    expect(html.replace(card, "")).not.toMatch(/Germany|Commerzbank|Combined|EUR/);
  });

  it("still offers the switch when categories can't be read", () => {
    expect(render(null, "us-only")).toContain("Switch to US and Germany...");
  });

  it("lists categories in the order it's given", () => {
    const html = render(CATEGORIES);

    expect(html.indexOf("Groceries")).toBeLessThan(html.indexOf("Dining"));
  });

  it("names each category action for screen readers", () => {
    const html = render(CATEGORIES);

    for (const label of [
      "Move Dining up",
      "Move Dining down",
      "Rename Dining",
      "Delete Dining",
    ]) {
      expect(html).toContain(`aria-label="${label}"`);
    }
  });

  it("makes the first category's up button and the last one's down button unavailable", () => {
    const html = render(CATEGORIES);

    expect(html).toMatch(/aria-label="Move Groceries up" disabled=""/);
    expect(html).toMatch(/aria-label="Move Dining down" disabled=""/);
    expect(html).not.toMatch(/aria-label="Move Dining up" disabled=""/);
  });

  it("shows a category still being added with every button unavailable", () => {
    // What the optimistic list holds while Add Category waits for the server.
    const html = render([
      ...CATEGORIES,
      { id: "pending:Travel", name: "Travel", position: 2, pending: true } as CategoryRow,
    ]);

    for (const label of ["Move Travel up", "Move Travel down", "Rename Travel", "Delete Travel"]) {
      expect(html).toMatch(new RegExp(`aria-label="${label}" disabled=""`));
    }
    expect(html.match(/<button[^>]*disabled=""[^>]*>Rename<\/button>/g)).toHaveLength(1);
    expect(html).not.toMatch(/aria-label="Delete Dining" disabled=""/);
  });

  it.each([
    ["with the categories", CATEGORIES],
    ["when the categories can't be read", null],
  ])("offers a backup in a Data section, last on the screen, %s", (_when, categories) => {
    const html = render(categories);
    const section = html.slice(html.indexOf('<section aria-label="Data"'));

    expect(html.indexOf("Base Currency")).toBeLessThan(html.indexOf(section));
    expect(section).toContain(">Data</h2>");
    expect(section).toContain(">Backup</h3>");
    expect(section).toMatch(/<button[^>]*>.*Back Up<\/button>/);
    // Neither is built yet: the dates are #64, and deleting is #66.
    expect(section).not.toMatch(/Last attempted|Last succeeded|Delete All Data/);
  });

  it.each([
    ["with the categories", CATEGORIES],
    ["when the categories can't be read", null],
  ])("has Savings Balances between Base Currency and Data, %s", (_when, categories) => {
    const html = render(categories);
    const at = [">Base Currency<", ">Savings Balances<", ">Chase Savings<", ">Data<"].map((text) =>
      html.indexOf(text),
    );

    expect(at).not.toContain(-1);
    expect(at).toEqual([...at].sort((a, b) => a - b));
  });

  it("says so when the savings balances can't be read, and shows the rest", () => {
    const html = render(CATEGORIES, "us-and-germany", null);

    expect(html).toContain("The savings balances can&#x27;t be loaded.");
    expect(html).not.toContain("No accounts are marked");
    expect(html).toContain("Groceries");
    expect(html).toContain(">Backup</h3>");
  });

  it("shows the base currency without a control to change it", () => {
    const html = render(CATEGORIES);
    const card = html.slice(
      html.indexOf("Base Currency"),
      html.indexOf('<section aria-label="Savings Balances"'),
    );

    expect(card).toContain(">USD</span>");
    expect(card).not.toMatch(/<(input|select|button)/);
  });

  it("still shows the base currency when categories can't be read", () => {
    const html = render(null);

    expect(html).toContain("The categories can&#x27;t be loaded.");
    expect(html).toContain("Base Currency");
    expect(html).not.toContain("No categories yet.");
  });
});
