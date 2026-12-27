import { describe, expect, it } from "vitest";
import { sumMinor } from "@/lib/money";
import { checkSplit, spreadLeft } from "./checkSplit";
import { SplitError } from "./errors";

function usd(minor: number) {
  return { minor, currency: "USD" };
}

const CHARGE = usd(-3796);

describe("checkSplit", () => {
  it.each([
    ["two parts filled in", [-299, -1699], 1798],
    ["a third part added", [-299, -1699, -1299], 499],
    ["everything split", [-299, -1699, -1299, -499], 0],
    ["a price that went up by $1.00", [-299, -1699, -1299, -399], 100],
    ["a subscription that ended", [-299, -1699, -1299, -499, -499], -499],
    ["one cent left", [-299, -1699, -1299, -498], 1],
  ])("gives what's left with %s", (_name, parts, left) => {
    expect(checkSplit(CHARGE, parts.map(usd))).toEqual({
      left: usd(left),
      problem: left === 0 ? null : "doesnt-add-up",
    });
  });

  it("measures what's left of money in the same way", () => {
    expect(checkSplit(usd(1000), [usd(300), usd(600)]).left).toEqual(usd(100));
    expect(checkSplit(usd(1000), [usd(300), usd(701)]).left).toEqual(usd(-1));
    expect(checkSplit(usd(1000), [usd(300), usd(700)]).problem).toBeNull();
  });

  it.each([
    ["no parts", [], 3796],
    ["one part for the whole charge", [-3796], 0],
  ])("needs at least two parts, not %s", (_name, parts, left) => {
    expect(checkSplit(CHARGE, parts.map(usd))).toEqual({
      left: usd(left),
      problem: "too-few-parts",
    });
  });

  it.each([
    ["against the charge's sign", [-4000, 204]],
    ["of zero", [-3796, 0]],
  ])("refuses a part %s, even when they add up", (_name, parts) => {
    expect(checkSplit(CHARGE, parts.map(usd))).toEqual({
      left: usd(0),
      problem: "wrong-sign",
    });
  });

  it("refuses a part in another currency, naming no figure", () => {
    expect.assertions(3);
    try {
      checkSplit(CHARGE, [usd(-3000), { minor: -796, currency: "EUR" }]);
    } catch (error) {
      expect(error).toBeInstanceOf(SplitError);
      expect(error).toHaveProperty("code", "currency-mismatch");
      expect(String(error)).not.toMatch(/\d|EUR|USD/);
    }
  });
});

describe("spreadLeft", () => {
  function spread(charge: number, parts: readonly number[]) {
    return spreadLeft(usd(charge), parts.map(usd)).map(({ minor }) => minor);
  }

  it("shares tax over the parts by size", () => {
    // 8% of 10.00 and 20.00.
    expect(spread(-3240, [-1000, -2000])).toEqual([-1080, -2160]);
  });

  it("gives the odd cent by running total, so the parts add up to the charge", () => {
    // 1.00 over three parts of 10.00 runs to 33, 67 and 100.
    expect(spread(-3100, [-1000, -1000, -1000])).toEqual([-1033, -1034, -1033]);
  });

  it("does the same for a refund", () => {
    expect(spread(3240, [1000, 2000])).toEqual([1080, 2160]);
  });

  it("changes nothing when nothing is left", () => {
    expect(spread(-3796, [-299, -1699, -1299, -499])).toEqual([-299, -1699, -1299, -499]);
  });

  it("spreads amounts whose product is past what a number holds exactly", () => {
    // The parts add up to 2^51, and 2.5 times that is left. The first share is
    // 112.5 at the end, which rounds up to 113. Plain numbers lose the half.
    expect(
      spread(-7_881_299_347_898_368, [-2_251_799_813_685_245, -3]),
    ).toEqual([-7_881_299_347_898_358, -10]);
  });

  it("adds up to the cent for any amount left, and never lowers a part", () => {
    const parts = [-99, -1, -1699, -333];
    for (let left = 0; left <= 300; left += 1) {
      const charge = sumMinor(parts) - left;
      const result = spread(charge, parts);

      expect(sumMinor(result)).toBe(charge);
      expect(result.every((minor, index) => minor <= parts[index])).toBe(true);
    }
  });

  it.each([
    ["there are no parts", []],
    ["the parts are over the charge", [-299, -3500]],
    ["a part goes against the charge", [-3000, 100]],
    ["a part is zero", [-3000, 0]],
  ])("refuses when %s", (_name, parts) => {
    expect(() => spreadLeft(CHARGE, parts.map(usd))).toThrow(
      expect.objectContaining({ code: "cannot-spread" }),
    );
  });
});
