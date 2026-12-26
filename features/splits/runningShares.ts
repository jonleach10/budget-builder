import { sumMinor } from "@/lib/money";

// tsconfig targets ES2017, which rules out BigInt literals such as 2n.
const TWO = BigInt(2);

/** A whole number's size, exactly. BigInt's own errors print a bad value. */
function sizeOf(minor: number): bigint {
  return BigInt(Math.abs(sumMinor([minor])));
}

/**
 * Divides a total by the size of each weight, so the shares always add up to it.
 *
 * Rounding each share on its own can miss the total. So the total is worked out
 * up to and including each weight, rounded half away from zero as convertMoney
 * does, and a share is the difference between two of those.
 *
 * The weights are above or below zero alike, and at least one isn't zero.
 */
export function runningShares(
  total: number,
  weights: readonly number[],
): number[] {
  const size = sizeOf(total);
  const whole = sizeOf(sumMinor(weights));
  let run = BigInt(0);
  let given = 0;

  return weights.map((weight) => {
    run += sizeOf(weight);
    const rounded = (size * run * TWO + whole) / (whole * TWO);
    // BigInt has no negative zero, so neither does a share.
    const upTo = Number(total < 0 ? -rounded : rounded);
    const share = upTo - given;
    given = upTo;
    return share;
  });
}
