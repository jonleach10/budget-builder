import { describe, expect, it } from "vitest";
import { deltaPercent, median, p95, quantile, speedUp, summarize } from "./stats.ts";

describe("quantile", () => {
  it("takes the middle value of an odd count, and the mean of the middle two of an even one", () => {
    expect(median([5, 1, 3])).toBe(3);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });

  it("interpolates p95 between the nearest ranks", () => {
    // 7 samples: rank (7 - 1) * 0.95 = 5.7, between the 6th (60) and 7th (70).
    expect(p95([10, 20, 30, 40, 50, 60, 70])).toBeCloseTo(67);
    expect(p95([100])).toBe(100);
  });

  it("gives the ends at 0 and 1", () => {
    expect(quantile([3, 9, 1], 0)).toBe(1);
    expect(quantile([3, 9, 1], 1)).toBe(9);
  });

  it("refuses a quantile outside 0 to 1", () => {
    expect(() => quantile([1], 1.5)).toThrow();
  });

  it("is NaN with nothing to go on", () => {
    expect(median([])).toBeNaN();
  });
});

describe("summarize", () => {
  it("leaves out values that aren't finite, such as a run that timed out", () => {
    expect(summarize([30, Number.NaN, 10, 20, Number.POSITIVE_INFINITY])).toEqual({
      n: 3,
      min: 10,
      median: 20,
      p95: 29,
      max: 30,
      mean: 20,
    });
  });

  it("doesn't reorder the values it's given", () => {
    const values = [3, 1, 2];
    summarize(values);
    expect(values).toEqual([3, 1, 2]);
  });
});

describe("deltaPercent and speedUp", () => {
  it("measure a halving as -50% and 2x", () => {
    expect(deltaPercent(200, 100)).toBe(-50);
    expect(speedUp(200, 100)).toBe(2);
  });

  it("measure a slowdown as a positive delta and below 1x", () => {
    expect(deltaPercent(100, 125)).toBe(25);
    expect(speedUp(100, 125)).toBe(0.8);
  });

  it("are NaN when either side is missing or zero", () => {
    expect(deltaPercent(0, 10)).toBeNaN();
    expect(speedUp(10, 0)).toBeNaN();
    expect(speedUp(Number.NaN, 10)).toBeNaN();
  });
});
