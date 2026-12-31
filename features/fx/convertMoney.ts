import { currencyExponent, type Money, MoneyError } from "@/lib/money";
import { FxError } from "./errors";

// tsconfig targets ES2017, which rules out BigInt literals such as 10n.
const TEN = BigInt(10);
const TWO = BigInt(2);
const MAX_SIZE = BigInt(Number.MAX_SAFE_INTEGER);

export function isCurrencyCode(text: string): boolean {
  return /^[A-Z]{3}$/.test(text);
}

function assertCurrency(currency: string): void {
  if (!isCurrencyCode(currency)) throw new MoneyError("bad-currency");
}

// BigInt's own errors print the value, so a bad value stops here first.
function assertMinor(minor: number): void {
  if (!Number.isInteger(minor)) throw new MoneyError("malformed");
  if (!Number.isSafeInteger(minor)) throw new MoneyError("out-of-range");
}

type Rate = { digits: bigint; scale: number };

/** Reads the rate as text, so it never passes through a float. */
function parseRate(rate: string): Rate {
  if (typeof rate !== "string" || !/^\d+(?:\.\d+)?$/.test(rate)) {
    throw new FxError("bad-rate");
  }

  const [whole, fraction = ""] = rate.split(".");
  const digits = BigInt(whole + fraction);
  if (digits === BigInt(0)) throw new FxError("bad-rate");

  return { digits, scale: fraction.length };
}

function assertConvertible(money: Money, targetCurrency: string): void {
  assertCurrency(money.currency);
  assertCurrency(targetCurrency);
  assertMinor(money.minor);
}

/** Multiplies by one rate and divides by another, and rounds only at the end. */
function convertByRatio(
  money: Money,
  times: Rate,
  over: Rate,
  targetCurrency: string,
): Money {
  const negative = money.minor < 0;
  const size = BigInt(Math.abs(money.minor));

  const numerator =
    size *
    times.digits *
    TEN ** BigInt(over.scale + currencyExponent(targetCurrency));
  const denominator =
    over.digits * TEN ** BigInt(times.scale + currencyExponent(money.currency));

  // Rounds half up on the size, then puts the sign back, so -0.005 and 0.005
  // both move away from zero. BigInt has no negative zero, so neither does the
  // result.
  const rounded = (numerator * TWO + denominator) / (denominator * TWO);
  if (rounded > MAX_SIZE) throw new MoneyError("out-of-range");

  return {
    minor: Number(negative ? -rounded : rounded),
    currency: targetCurrency,
  };
}

/** Converts at a decimal rate holding target units per one source unit. */
export function convertMoney(
  money: Money,
  rate: string,
  targetCurrency: string,
): Money {
  assertConvertible(money, targetCurrency);
  return convertByRatio(money, parseRate(rate), parseRate("1"), targetCurrency);
}

/**
 * Converts between two currencies whose rates are both against a third, such as
 * two rows' locked rates to USD. Within one currency the amount never changes,
 * even when the two rates differ.
 */
export function convertAtRates(
  money: Money,
  fromRate: string,
  toRate: string,
  targetCurrency: string,
): Money {
  assertConvertible(money, targetCurrency);
  const from = parseRate(fromRate);
  const to = parseRate(toRate);

  if (money.currency === targetCurrency) return { ...money };
  return convertByRatio(money, from, to, targetCurrency);
}
