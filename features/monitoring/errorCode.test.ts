import { describe, expect, it } from "vitest";
import { FxError } from "@/features/fx/errors";
import { StatementError } from "@/features/import/errors";
import { ReadRowsError } from "@/lib/readAllRows";
import { EVERY_CODE } from "./__fixtures__/everyCode";
import { errorCode, isCodeOf, isReported } from "./errorCode";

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
