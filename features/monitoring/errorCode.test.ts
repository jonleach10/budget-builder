import { describe, expect, it } from "vitest";
import { BudgetError } from "@/features/budget/errors";
import { FxError } from "@/features/fx/errors";
import { StatementError } from "@/features/import/errors";
import { MoneyError } from "@/lib/money";
import { errorCode, isCodeOf } from "./errorCode";

describe("errorCode", () => {
  it.each([
    [new FxError("no-rate"), "no-rate"],
    [new MoneyError("out-of-range"), "out-of-range"],
    [new BudgetError("entry-currency-mismatch"), "entry-currency-mismatch"],
    [new StatementError("balance-mismatch", 12), "balance-mismatch"],
  ])("reads the code of %s", (error, code) => {
    expect(errorCode(error)).toBe(code);
  });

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
});
