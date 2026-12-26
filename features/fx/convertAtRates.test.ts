import { describe, expect, it } from "vitest";
import { MoneyError } from "@/lib/money";
import { convertAtRates } from "./convertMoney";
import { FxError } from "./errors";

function usd(minor: number) {
  return { minor, currency: "USD" };
}

function eur(minor: number) {
  return { minor, currency: "EUR" };
}

describe("convertAtRates", () => {
  it.each([
    ["dollars to euros", usd(10000), "1", "1.08", "EUR", 9259],
    ["euros to dollars", eur(9000), "1.10", "1", "USD", 9900],
    ["dollars that fill a euro payment", eur(20000), "1.08", "1", "USD", 21600],
    ["euros that fill a dollar payment", usd(10000), "1", "1.10", "EUR", 9091],
  ])("converts %s", (_name, amount, from, to, currency, minor) => {
    expect(convertAtRates(amount, from, to, currency)).toEqual({
      minor,
      currency,
    });
  });

  it("rounds a half away from zero, either way", () => {
    // 10005 at 0.90 is exactly 9004.5.
    expect(convertAtRates(eur(10005), "0.90", "1", "USD").minor).toBe(9005);
    expect(convertAtRates(eur(-10005), "0.90", "1", "USD").minor).toBe(-9005);
  });

  it("rounds once, not after each rate", () => {
    // 1 × 0.5 ÷ 1.2 is 0.41, so 0. Rounding 0.5 up to 1 first would give 1.
    expect(
      convertAtRates({ minor: 1, currency: "GBP" }, "0.5", "1.2", "EUR").minor,
    ).toBe(0);
  });

  it("converts between currencies with different decimals", () => {
    // 1500 yen at 0.0070 is 10.50 dollars, and 10.50 ÷ 1.05 is 10.00 euros.
    expect(
      convertAtRates({ minor: 1500, currency: "JPY" }, "0.0070", "1.05", "EUR"),
    ).toEqual(eur(1000));
    expect(convertAtRates(eur(1000), "1.05", "0.0070", "JPY")).toEqual({
      minor: 1500,
      currency: "JPY",
    });
  });

  it("leaves an amount alone within one currency, whatever the rates", () => {
    expect(convertAtRates(eur(5000), "1.10", "1.08", "EUR")).toEqual(eur(5000));
  });

  it.each([
    ["from", "0", "1.08", "USD"],
    ["to", "1.08", "0", "USD"],
    ["to", "1.08", "-1", "USD"],
    ["from, within one currency", "abc", "1", "EUR"],
    ["to, within one currency", "1", "abc", "EUR"],
  ])("rejects a bad rate to convert %s", (_name, from, to, currency) => {
    expect(() => convertAtRates(eur(100), from, to, currency)).toThrow(FxError);
  });

  it.each([
    ["a currency that isn't a code", { minor: 100, currency: "eur" }, "USD", "bad-currency"],
    ["a target that isn't a code", eur(100), "usd", "bad-currency"],
    ["a fraction of a minor unit", eur(1.5), "USD", "malformed"],
    ["a fraction, within one currency", eur(1.5), "EUR", "malformed"],
    ["an amount too large to hold", eur(Number.MAX_SAFE_INTEGER + 1), "USD", "out-of-range"],
    ["a result too large to hold", eur(Number.MAX_SAFE_INTEGER), "USD", "out-of-range"],
  ])("rejects %s", (_name, amount, currency, reason) => {
    expect.assertions(2);
    try {
      convertAtRates(amount, "2", "1", currency);
    } catch (error) {
      expect(error).toBeInstanceOf(MoneyError);
      expect(error).toHaveProperty("reason", reason);
    }
  });
});
