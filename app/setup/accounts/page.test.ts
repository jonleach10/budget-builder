import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AccountRow } from "@/features/accounts/accountChanges";
import { loadAccounts } from "@/features/accounts/accountStore";
import { currentCountries } from "@/features/settings/currentCountries";
import Page from "./page";

vi.mock("@/features/auth/requireSession", () => ({
  requireSession: vi.fn(),
  serverClient: vi.fn(),
}));
vi.mock("@/features/accounts/accountStore", () => ({ loadAccounts: vi.fn() }));
vi.mock("@/features/settings/currentCountries", () => ({
  currentCountries: vi.fn(),
}));

const CHECKING: AccountRow = {
  id: "acc-checking",
  name: "Sample Checking",
  last_four: "1111",
  format: "chase-bank",
  currency: "USD",
  country: "US",
  is_savings: false,
};
const GIROKONTO: AccountRow = {
  id: "acc-girokonto",
  name: "Sample Girokonto",
  last_four: "3333",
  format: "commerzbank",
  currency: "EUR",
  country: "DE",
  is_savings: false,
};

async function render(): Promise<string> {
  return renderToStaticMarkup(await Page());
}

beforeEach(() => {
  vi.mocked(loadAccounts).mockResolvedValue([CHECKING, GIROKONTO]);
});

describe("/setup/accounts", () => {
  it("lists no German account with US Only", async () => {
    vi.mocked(currentCountries).mockResolvedValue("us-only");

    const html = await render();

    expect(html).toContain("Sample Checking");
    expect(html).not.toMatch(/Girokonto|Commerzbank/);
  });

  it("lists every account with US and Germany", async () => {
    vi.mocked(currentCountries).mockResolvedValue("us-and-germany");

    const html = await render();

    expect(html).toContain("Sample Checking");
    expect(html).toContain("Sample Girokonto");
  });

  it("still says so with US Only when the accounts can't be read", async () => {
    vi.mocked(currentCountries).mockResolvedValue("us-only");
    vi.mocked(loadAccounts).mockResolvedValue(null);

    expect(await render()).toContain("Your accounts can&#x27;t be loaded.");
  });
});
