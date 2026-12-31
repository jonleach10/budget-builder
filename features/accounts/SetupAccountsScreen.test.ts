import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { AccountRow } from "./accountChanges";
import { kindOptions } from "./accountKinds";
import { SetupAccountsScreen } from "./SetupAccountsScreen";

vi.mock("@/features/auth/requireSession", () => ({
  requireSession: vi.fn(),
  serverClient: vi.fn(),
}));

const SAVINGS: AccountRow = {
  id: "acc-savings",
  name: "Sample Savings",
  last_four: "4444",
  format: "chase-bank",
  currency: "USD",
  country: "US",
  is_savings: true,
};

function render(accounts: readonly AccountRow[] | null): string {
  return renderToStaticMarkup(
    createElement(SetupAccountsScreen, { accounts, kinds: kindOptions("us-only") }),
  );
}

describe("SetupAccountsScreen", () => {
  it("lists each account added so far with its type and last four", () => {
    const html = render([SAVINGS]);

    expect(html).toContain(">Add Your Accounts</h1>");
    expect(html).toContain("Sample Savings");
    expect(html).toContain("Chase Savings · Ending 4444");
  });

  it("has the Add Account form inline, with the types the countries allow", () => {
    const html = render([]);

    expect(html).toMatch(/<form[^>]*aria-label="Add Account"/);
    expect(html).not.toContain("Commerzbank");
  });

  it("continues to Overview once there's an account", () => {
    expect(render([SAVINGS])).toMatch(/<a[^>]*href="\/overview"[^>]*>Continue<\/a>/);
  });

  it("lets an owner with none skip to Overview", () => {
    const html = render([]);

    expect(html).toContain("No accounts added yet.");
    expect(html).toMatch(/<a[^>]*href="\/overview"[^>]*>Skip for Now<\/a>/);
  });

  it("says when the accounts can't be read, and still offers the form", () => {
    const html = render(null);

    expect(html).toContain("Your accounts can&#x27;t be loaded.");
    expect(html).toMatch(/<form[^>]*aria-label="Add Account"/);
  });
});
