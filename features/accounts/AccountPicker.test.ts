import { describe, expect, it } from "vitest";
import { accountHref } from "./accountParams";
import { otherAccountHrefs } from "./AccountPicker";

const PERIOD = { kind: "range", from: "2026-10", to: "2026-12" } as const;

const option = (id: string, name: string) => ({
  id,
  label: name,
  name,
  href: accountHref(id, PERIOD),
});

describe("otherAccountHrefs", () => {
  it("is every other account's page, for the same period, in the picker's order", () => {
    expect(
      otherAccountHrefs({
        selected: "acct-checking",
        options: [
          option("acct-card", "Sandbox Card"),
          option("acct-checking", "Sandbox Checking"),
          option("acct-giro", "Girokonto"),
        ],
      }),
    ).toEqual([
      "/accounts?account=acct-card&from=2026-10&to=2026-12",
      "/accounts?account=acct-giro&from=2026-10&to=2026-12",
    ]);
  });

  it("is nothing when there's one account to show", () => {
    expect(
      otherAccountHrefs({
        selected: "acct-card",
        options: [option("acct-card", "Sandbox Card")],
      }),
    ).toEqual([]);
  });
});
