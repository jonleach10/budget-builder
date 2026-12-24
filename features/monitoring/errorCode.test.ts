import { describe, expect, it } from "vitest";
import { BudgetError, type BudgetErrorCode } from "@/features/budget/errors";
import { FxError, type FxErrorReason } from "@/features/fx/errors";
import { StatementError, type StatementErrorCode } from "@/features/import/errors";
import { DatabaseError, type DatabaseOperation } from "@/lib/databaseError";
import { MoneyError, type MoneyErrorReason } from "@/lib/money";
import { ReadRowsError } from "@/lib/readAllRows";
import { errorCode, isCodeOf, isReported } from "./errorCode";

/**
 * The table once more, so a changed answer has to be changed here too. A new
 * code fails the type check in both places until someone decides on it.
 */
const FX = {
  "bad-rate": true,
  "bad-request": true,
  "no-rate": true,
  "refused-address": true,
  "request-failed": true,
  "unexpected-response": true,
} satisfies Record<FxErrorReason, boolean>;

const MONEY = {
  malformed: true,
  "too-many-decimals": true,
  "out-of-range": true,
  "bad-currency": true,
} satisfies Record<MoneyErrorReason, boolean>;

const BUDGET = {
  "invalid-month": true,
  "invalid-amount": true,
  "entry-currency-mismatch": true,
  "invalid-date": true,
  "comparison-mismatch": true,
  "conversion-currency-mismatch": true,
  "unknown-account": true,
} satisfies Record<BudgetErrorCode, boolean>;

const STATEMENT = {
  "unknown-format": false,
  "unknown-account": false,
  "account-format-mismatch": false,
  "mixed-accounts": false,
  "no-rows": false,
  "malformed-row": false,
  "invalid-date": false,
  "invalid-amount": false,
  "currency-mismatch": false,
  "balance-mismatch": false,
  "german-accounts-off": false,
} satisfies Record<StatementErrorCode, boolean>;

const DATABASE = {
  "import-transactions": true,
  "read-accounts": true,
  "read-categories": true,
  "read-confirmed-rows": true,
  "read-nearby-rows": true,
  "read-rates": true,
  "read-rules": true,
  "read-settings": true,
} satisfies Record<DatabaseOperation, boolean>;

function cases<Code extends string>(
  table: Record<Code, boolean>,
  make: (code: Code) => Error,
): [string, string, Error, boolean][] {
  return (Object.entries(table) as [Code, boolean][]).map(([code, reported]) => {
    const error = make(code);
    return [error.name, code, error, reported];
  });
}

const EVERY_CODE = [
  ...cases(FX, (code) => new FxError(code)),
  ...cases(MONEY, (code) => new MoneyError(code)),
  ...cases(BUDGET, (code) => new BudgetError(code)),
  ...cases(STATEMENT, (code) => new StatementError(code)),
  ...cases(DATABASE, (code) => new DatabaseError(code)),
  ...cases(DATABASE, (code) => new ReadRowsError(code)),
];

describe("isReported", () => {
  it.each(EVERY_CODE)("%s %s", (_class, code, error, reported) => {
    expect(errorCode(error)).toBe(code);
    expect(isReported(error)).toBe(reported);
  });

  it.each([
    ["an error with no code", new TypeError("x")],
    ["a read that doesn't say what it was for", new ReadRowsError()],
    ["a database's own error", Object.assign(new Error("x"), { code: "23505" })],
    ["a code its class doesn't have", Object.assign(new StatementError("no-rows"), { code: "no-rate" })],
    ["thrown text", "no-rows"],
    ["nothing", undefined],
  ])("reports %s, because nobody expected it", (_name, failure) => {
    expect(isReported(failure)).toBe(true);
  });
});

describe("errorCode", () => {
  // The server bundles this module apart from the pages, so the page's class
  // isn't this module's class and instanceof can't be used.
  it("reads the code of an app error made by another copy of its class", () => {
    const copy = Object.assign(new Error("x"), { name: "FxError", reason: "no-rate" });

    expect(errorCode(copy)).toBe("no-rate");
  });

  it.each([
    ["a database error", Object.assign(new Error("x"), { code: "23505" })],
    ["a code the app doesn't have", Object.assign(new FxError("no-rate"), { reason: "SAMPLE REWE" })],
    ["another app error's code", Object.assign(new FxError("no-rate"), { reason: "invalid-month" })],
    ["a class named after an object's own field", Object.assign(new Error("x"), { name: "constructor", code: "name" })],
    ["a code named after an object's own field", Object.assign(new FxError("no-rate"), { reason: "constructor" })],
    ["thrown text", "no-rate"],
    ["nothing", undefined],
  ])("gives none for %s", (_name, error) => {
    expect(errorCode(error)).toBeUndefined();
  });
});

describe("isCodeOf", () => {
  it("only accepts a code its own class has", () => {
    expect(isCodeOf("BudgetError", "invalid-month")).toBe(true);
    expect(isCodeOf("FxError", "invalid-month")).toBe(false);
    expect(isCodeOf("Error", "invalid-month")).toBe(false);
    expect(isCodeOf("FxError", undefined)).toBe(false);
  });

  it("knows a code that isn't reported, so a crash with it still names it", () => {
    expect(isCodeOf("StatementError", "no-rows")).toBe(true);
  });
});
