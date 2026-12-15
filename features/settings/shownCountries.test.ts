import { describe, expect, it } from "vitest";
import {
  shownAccounts,
  shownCountries,
  showsGermany,
  withShownAccounts,
} from "./shownCountries";

const CHECKING = { id: "acct-us", name: "Joint Checking", country: "US" } as const;
const GIROKONTO = { id: "acct-de", name: "Girokonto", country: "DE" } as const;
const ACCOUNTS = [CHECKING, GIROKONTO];

describe("shownCountries", () => {
  it("shows only the US for US Only", () => {
    expect(shownCountries("us-only")).toEqual(["US"]);
    expect(showsGermany("us-only")).toBe(false);
  });

  it("shows both countries for US and Germany", () => {
    expect(shownCountries("us-and-germany")).toEqual(["US", "DE"]);
    expect(showsGermany("us-and-germany")).toBe(true);
  });

  // The layout sends an owner who hasn't chosen to setup, so nothing shows anyway.
  it("shows both countries before the owner has chosen, as before the setting", () => {
    expect(shownCountries(null)).toEqual(["US", "DE"]);
  });
});

describe("shownAccounts", () => {
  it("leaves out German accounts for US Only", () => {
    expect(shownAccounts(ACCOUNTS, "us-only")).toEqual([CHECKING]);
  });

  it("keeps every account for US and Germany", () => {
    expect(shownAccounts(ACCOUNTS, "us-and-germany")).toEqual(ACCOUNTS);
  });
});

describe("withShownAccounts", () => {
  const source = {
    accounts: ACCOUNTS,
    rows: [
      { id: "row-us", accountId: "acct-us" },
      { id: "row-de", accountId: "acct-de" },
    ],
    thisMonth: "2026-11",
  };

  it("leaves out German accounts and their rows for US Only, and keeps the rest", () => {
    expect(withShownAccounts(source, "us-only")).toEqual({
      accounts: [CHECKING],
      rows: [{ id: "row-us", accountId: "acct-us" }],
      thisMonth: "2026-11",
    });
  });

  it("changes nothing for US and Germany", () => {
    expect(withShownAccounts(source, "us-and-germany")).toEqual(source);
  });
});
