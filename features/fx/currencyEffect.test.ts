import { describe, expect, it } from "vitest";
import { MoneyError } from "@/lib/money";
import { convertMoney } from "./convertMoney";
import { averageRate, splitCurrencyEffect, type MonthSpent } from "./currencyEffect";

/** Every amount here is made up. Rows are signed as the bank does: negative is money out. */

type GermanRow = readonly [minor: number, rate: string];

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

/** A month from its rows, each locked in USD at its own rate, as import does. */
function month(us: number | null, german: readonly GermanRow[] = []): MonthSpent {
  if (german.length === 0) return { us, germany: null };

  const euros = german.map(([minor]) => minor);
  const dollars = german.map(
    ([minor, rate]) => convertMoney({ minor, currency: "EUR" }, rate, "USD").minor,
  );
  return {
    us,
    germany: {
      counted: { eur: -sum(euros), usd: -sum(dollars) },
      bank: { eur: sum(euros.map(Math.abs)), usd: sum(dollars.map(Math.abs)) },
    },
  };
}

function expectAddsUp(now: MonthSpent, last: MonthSpent): void {
  const { change, usSpending, germanySpending, currencyEffect } = splitCurrencyEffect(now, last);
  const spent = ({ us, germany }: MonthSpent) => (us ?? 0) + (germany?.counted.usd ?? 0);

  expect(usSpending + germanySpending + currencyEffect).toBe(change);
  expect(change).toBe(spent(now) - spent(last));
}

const SEPTEMBER = month(20000, [
  [-10000, "1.1000"],
  [-5000, "1.1200"],
  [2000, "1.1100"],
]);
const OCTOBER = month(18000, [
  [-12000, "1.0500"],
  [-4000, "1.0600"],
]);

describe("splitCurrencyEffect", () => {
  it("splits the change into US spending, Germany spending and the currency effect", () => {
    // Last month's rate is 18820 / 17000, so 16000 is 17712.94 at it, or 17713.
    expect(splitCurrencyEffect(OCTOBER, SEPTEMBER)).toEqual({
      change: 460,
      usSpending: -2000,
      germanySpending: 3333,
      currencyEffect: -873,
    });
  });

  it("works on rows that were each rounded at import", () => {
    const last = month(250000, [
      [-4999, "1.0837"],
      [-12345, "1.0912"],
      [1500, "1.0795"],
    ]);
    const now = month(243210, [
      [-8050, "1.0550"],
      [-9999, "1.0601"],
    ]);

    // 18049 at 20507 / 18844 is 19641.84.
    expect(splitCurrencyEffect(now, last)).toEqual({
      change: -4966,
      usSpending: -6790,
      germanySpending: 2373,
      currencyEffect: -549,
    });
  });

  it("is all currency effect when the euros are the same and no refund had another rate", () => {
    const last = month(null, [[-13000, "1.1000"]]);
    const now = month(null, [[-13000, "1.0600"]]);

    expect(splitCurrencyEffect(now, last)).toMatchObject({
      germanySpending: 0,
      currencyEffect: -520,
    });
  });

  it("has no currency effect when every row got the same rate", () => {
    const last = month(null, [[-10000, "1.1000"]]);
    const now = month(null, [
      [-9000, "1.1000"],
      [-6000, "1.1000"],
    ]);

    expect(splitCurrencyEffect(now, last)).toEqual({
      change: 5500,
      usSpending: 0,
      germanySpending: 5500,
      currencyEffect: 0,
    });
  });

  it("counts all of it as spending when last month had no German row", () => {
    expect(splitCurrencyEffect(month(null, [[-5000, "1.0800"]]), month(100))).toEqual({
      change: 5300,
      usSpending: -100,
      germanySpending: 5400,
      currencyEffect: 0,
    });
  });

  it("has no currency effect when this month has no German row", () => {
    expect(splitCurrencyEffect(month(100), month(null, [[-80000, "1.1000"]]))).toEqual({
      change: -87900,
      usSpending: 100,
      germanySpending: -88000,
      currencyEffect: 0,
    });
  });

  it("still has a rate from a last month whose refunds outweighed its spending", () => {
    const last = month(null, [[3000, "1.0900"]]);
    const now = month(null, [[-5000, "1.0800"]]);

    // 5000 at 1.09 is 5450, on top of the 3270 that came back.
    expect(splitCurrencyEffect(now, last)).toEqual({
      change: 8670,
      usSpending: 0,
      germanySpending: 8720,
      currencyEffect: -50,
    });
  });

  it("puts a purchase and its refund at two rates down to the rate", () => {
    const now = month(20000, [
      [-10000, "1.0800"],
      [10000, "1.0900"],
    ]);

    expect(splitCurrencyEffect(now, SEPTEMBER)).toEqual({
      change: -14480,
      usSpending: 0,
      germanySpending: -14380,
      currencyEffect: -100,
    });
  });

  // Dollars over euros, net of the refund, would be $6.05 in the first and
  // -$3.90 in the second. Both would still add up.
  it.each<[string, string, string, number, number, number]>([
    ["cheaper", "1.1000", "1.0500", 16597, -362, 10751],
    ["dearer", "1.0500", "1.1000", 17588, -358, 10749],
  ])(
    "isn't distorted by a refund that nearly cancels last month, at a %s rate",
    (_name, bought, refunded, germanySpending, currencyEffect, rate) => {
      const last = month(20000, [
        [-10000, bought],
        [9900, refunded],
      ]);
      const now = { ...OCTOBER, us: 20000 };

      expect(splitCurrencyEffect(now, last)).toMatchObject({
        usSpending: 0,
        germanySpending,
        currencyEffect,
      });
      expect(averageRate(last)).toBe(rate);
      expectAddsUp(now, last);
    },
  );

  it("takes the rate from what the bank booked, not from the cent left after paying back", () => {
    // €200.00 at 1.08, with all but a cent paid back. That cent alone is $0.01.
    const last: MonthSpent = {
      us: null,
      germany: { counted: { eur: 1, usd: 1 }, bank: { eur: 20000, usd: 21600 } },
    };
    const now = month(null, [[-10000, "1.0800"]]);

    expect(splitCurrencyEffect(now, last)).toMatchObject({
      germanySpending: 10799,
      currencyEffect: 0,
    });
  });

  it.each([
    [100, 108],
    [-100, -108],
  ])("rounds exactly half a cent away from zero, for %i", (eur, atLastRate) => {
    const last: MonthSpent = {
      us: null,
      germany: { counted: { eur: 200, usd: 215 }, bank: { eur: 200, usd: 215 } },
    };
    const now: MonthSpent = {
      us: null,
      germany: { counted: { eur, usd: 0 }, bank: { eur: 100, usd: 100 } },
    };

    expect(splitCurrencyEffect(now, last).germanySpending).toBe(atLastRate - 215);
    expectAddsUp(now, last);
  });

  it("stays exact when the step in between is past what a number holds", () => {
    const last: MonthSpent = {
      us: null,
      germany: { counted: { eur: 0, usd: 0 }, bank: { eur: 10000, usd: 11001 } },
    };
    const eur = 9_007_199_254_740;
    const now: MonthSpent = {
      us: null,
      germany: { counted: { eur, usd: 0 }, bank: { eur, usd: eur } },
    };

    expect(splitCurrencyEffect(now, last).germanySpending).toBe(9_908_819_900_139);
  });

  it("refuses a result past what a number holds", () => {
    const eur = Number.MAX_SAFE_INTEGER;
    const last = month(null, [[-10000, "1.1000"]]);
    const now: MonthSpent = {
      us: null,
      germany: { counted: { eur, usd: 0 }, bank: { eur, usd: 0 } },
    };

    expect(() => splitCurrencyEffect(now, last)).toThrow(MoneyError);
  });

  it("adds up for 1,000 made-up pairs of months, at a rate their rows had", () => {
    let seed = 20261227;
    /** The same numbers on every run, from 0 up to the limit. */
    const next = (limit: number) => {
      seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
      return (seed >>> 8) % limit;
    };
    const madeUp = () => {
      const rates: number[] = [];
      const rows = Array.from({ length: 1 + next(5) }, (): GermanRow => {
        const rate = 9000 + next(4001);
        rates.push(rate);
        // Large enough that rounding at import can't move a row's own rate far.
        const size = 10000 + next(50000);
        const text = String(rate).padStart(5, "0");
        return [next(4) === 0 ? size : -size, `${text.slice(0, -4)}.${text.slice(-4)}`];
      });
      return { rates, spent: month(next(300000) - 50000, rows) };
    };

    for (let pair = 0; pair < 1000; pair += 1) {
      const [last, now] = [madeUp(), madeUp()];
      expectAddsUp(now.spent, last.spent);

      const rate = averageRate(last.spent);
      expect(rate).toBeGreaterThanOrEqual(Math.min(...last.rates) - 1);
      expect(rate).toBeLessThanOrEqual(Math.max(...last.rates) + 1);

      const { counted, bank } = last.spent.germany!;
      const atLastRate =
        splitCurrencyEffect(now.spent, last.spent).germanySpending + counted.usd;
      const exact = now.spent.germany!.counted.eur * bank.usd;
      expect(2 * Math.abs(atLastRate * bank.eur - exact)).toBeLessThanOrEqual(bank.eur);
    }
  });
});

describe("averageRate", () => {
  it("is in ten-thousandths of a dollar, weighted by each row's size", () => {
    // 18820 / 17000 is 1.10706.
    expect(averageRate(SEPTEMBER)).toBe(11071);
    // 16840 / 16000 is 1.0525.
    expect(averageRate(OCTOBER)).toBe(10525);
  });

  it("is none in a month with no German row, or with only a row of €0.00", () => {
    expect(averageRate(month(100))).toBeNull();
    expect(averageRate(month(100, [[0, "1.0800"]]))).toBeNull();
  });
});
