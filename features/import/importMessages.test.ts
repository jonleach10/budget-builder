import { describe, expect, it } from "vitest";
import { StatementError } from "./errors";
import { asksForAccount, failureMessage, FileRefused } from "./importMessages";

function messageFor(code: ConstructorParameters<typeof StatementError>[0]): string {
  return failureMessage(
    new FileRefused("statement.csv", new StatementError(code), "us-only"),
  );
}

describe("asksForAccount", () => {
  it("is true for a file with no matching account, which points to Accounts", () => {
    const message = messageFor("unknown-account");

    expect(message).toContain("Add the account on Accounts");
    expect(asksForAccount(message)).toBe(true);
  });

  it.each(["unknown-format", "account-format-mismatch", "no-rows"] as const)(
    "is false for %s",
    (code) => {
      expect(asksForAccount(messageFor(code))).toBe(false);
    },
  );
});
