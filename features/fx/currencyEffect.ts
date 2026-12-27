import { MoneyError, sumMinor } from "@/lib/money";

// tsconfig targets ES2017, which rules out BigInt literals such as 2n.
const TWO = BigInt(2);
const MAX_SIZE = BigInt(Number.MAX_SAFE_INTEGER);

/** Rates are shown to four decimals. */
const RATE_UNITS = 10_000;

/** Euros in cents, and what the same rows came to in US cents at their locked rates. */
type EurosInUsd = { eur: number; usd: number };

/** One month's Spent, in cents, by country. Money out is positive, so a refund lowers it. */
export type MonthSpent = {
  /** Null when no US row counts, which isn't the same as $0. */
  us: number | null;
  /** Null when no German row counts. */
  germany: {
    /** What Spent counts: less what was paid back, and by a split row's parts. */
    counted: EurosInUsd;
    /** The bank's own amounts of those rows, each by its size, which is where the rate comes from. */
    bank: EurosInUsd;
  } | null;
};

/** In US cents. The three parts always add up to the change. */
type SpentChange = {
  change: number;
  usSpending: number;
  /** The change in euros spent, at last month's rate. */
  germanySpending: number;
  /** What the euro rate moving since last month did. */
  currencyEffect: number;
};

const NOTHING: EurosInUsd = { eur: 0, usd: 0 };

/** A whole number's size, exactly. BigInt's own errors print a bad value. */
function sizeOf(minor: number): bigint {
  return BigInt(Math.abs(sumMinor([minor])));
}

/** Multiplies by the rows' average rate, and rounds half away from zero, as convertMoney does. */
function atRateOf({ eur, usd }: EurosInUsd, amount: number): number {
  const over = sizeOf(eur);
  const rounded = (sizeOf(amount) * sizeOf(usd) * TWO + over) / (over * TWO);
  if (rounded > MAX_SIZE) throw new MoneyError("out-of-range");
  // BigInt has no negative zero, so neither does the result.
  return Number(amount < 0 ? -rounded : rounded);
}

/**
 * The average of the rates locked on the month's German rows, in ten-thousandths
 * of a dollar, or null when there's none. It's for showing, and never feeds back
 * into a money value. Each row weighs in by its size, so the average is between
 * rates the rows really got. Dollars over euros net of refunds isn't: a refund that
 * nearly cancels the month can make that $6.05, or below zero.
 *
 * It comes from each row's dollars, which import rounded to the cent. That can move
 * it past the rows' own rates in a month of a few euros, and not to be seen from
 * about €100.00.
 */
export function averageRate({ germany }: MonthSpent): number | null {
  if (germany === null || germany.bank.eur === 0) return null;
  return atRateOf(germany.bank, RATE_UNITS);
}

/**
 * Splits the change in Combined's Spent since last month. This month's euros at
 * last month's average rate is the only rounded number, and it's in both German
 * parts with opposite signs. So the parts add up to the cent whatever it is, and
 * their adding up says nothing about whether the rate is right.
 *
 * With no rate from last month there's nothing to compare the rate with, so the
 * whole German change counts as spending.
 */
export function splitCurrencyEffect(month: MonthSpent, last: MonthSpent): SpentChange {
  const [us, lastUs] = [month.us ?? 0, last.us ?? 0];
  const euros = month.germany?.counted ?? NOTHING;
  const lastEuros = last.germany?.counted ?? NOTHING;
  const lastBank = last.germany?.bank ?? NOTHING;
  const atLastRate = lastBank.eur === 0 ? euros.usd : atRateOf(lastBank, euros.eur);

  return {
    change: sumMinor([us, euros.usd, -lastUs, -lastEuros.usd]),
    usSpending: sumMinor([us, -lastUs]),
    germanySpending: sumMinor([atLastRate, -lastEuros.usd]),
    currencyEffect: sumMinor([euros.usd, -atLastRate]),
  };
}
