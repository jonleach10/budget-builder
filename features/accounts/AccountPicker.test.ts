import { describe, expect, it } from "vitest";
import { otherAccountHrefs } from "./AccountPicker";

const PERIOD = { kind: "range", from: "2026-10", to: "2026-12" } as const;

const option = (id: string, name: string) => ({ id, label: name, name });

describe("otherAccountHrefs", () => {
  it("is every account but the chosen one, for the chosen period, in the picker's order", () => {
    expect(
      otherAccountHrefs(
        {
          options: [
            option("acct-card", "Sandbox Card"),
            option("acct-checking", "Sandbox Checking"),
            option("acct-giro", "Girokonto"),
          ],
        },
        { accountId: "acct-checking", period: PERIOD },
      ),
    ).toEqual([
      "/accounts?account=acct-card&from=2026-10&to=2026-12",
      "/accounts?account=acct-giro&from=2026-10&to=2026-12",
    ]);
  });

  it("is nothing when there's one account to show", () => {
    expect(
      otherAccountHrefs(
        { options: [option("acct-card", "Sandbox Card")] },
        { accountId: "acct-card", period: PERIOD },
      ),
    ).toEqual([]);
  });
});
