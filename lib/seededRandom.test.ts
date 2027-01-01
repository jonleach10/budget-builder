import { expect, it } from "vitest";
import { seededRandom } from "./seededRandom";

const first = (seed: number, count: number) => {
  const random = seededRandom(seed);
  return Array.from({ length: count }, random);
};

it("gives the same numbers for the same seed, and others for another", () => {
  expect(first(202701, 50)).toEqual(first(202701, 50));
  expect(first(202701, 50)).not.toEqual(first(202702, 50));
});

it("stays from 0 up to 1, spread over all of it", () => {
  const numbers = first(1, 1_000);
  expect(numbers.every((number) => number >= 0 && number < 1)).toBe(true);
  for (const tenth of Array.from({ length: 10 }, (_, index) => index / 10)) {
    const inIt = numbers.filter((number) => number >= tenth && number < tenth + 0.1).length;
    expect(inIt, `from ${tenth}`).toBeGreaterThan(50);
  }
});
