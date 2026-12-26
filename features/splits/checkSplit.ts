import { sumMinor, type Money } from "@/lib/money";
import { SplitError } from "./errors";
import { runningShares } from "./runningShares";

type SplitCheck = {
  /** Above zero is still to split, and below zero is over the charge. */
  left: Money;
  /** The first thing that stops the split, or null when it can be saved. */
  problem: "too-few-parts" | "wrong-sign" | "doesnt-add-up" | null;
};

function hasSignOf(charge: Money, part: Money): boolean {
  return part.minor !== 0 && part.minor < 0 === charge.minor < 0;
}

/**
 * Checks parts against the bank's amount, all signed as the bank's. A split
 * needs at least two parts with the charge's sign that add up to it to the cent.
 */
export function checkSplit(
  charge: Money,
  parts: readonly Money[],
): SplitCheck {
  if (parts.some(({ currency }) => currency !== charge.currency)) {
    throw new SplitError("currency-mismatch");
  }

  const used = sumMinor(parts.map(({ minor }) => minor));
  // Money out is negative, so the sign turns round to measure what's left.
  const left =
    charge.minor < 0
      ? sumMinor([used, -charge.minor])
      : sumMinor([charge.minor, -used]);

  let problem: SplitCheck["problem"] = null;
  if (parts.length < 2) problem = "too-few-parts";
  else if (!parts.every((part) => hasSignOf(charge, part))) problem = "wrong-sign";
  else if (left !== 0) problem = "doesnt-add-up";

  return { left: { minor: left, currency: charge.currency }, problem };
}

/**
 * The parts with what's left of the charge shared over them by size, such as
 * tax that Apple doesn't list as a purchase. They then add up to the charge.
 */
export function spreadLeft(charge: Money, parts: readonly Money[]): Money[] {
  const { left } = checkSplit(charge, parts);
  if (
    parts.length === 0 ||
    left.minor < 0 ||
    !parts.every((part) => hasSignOf(charge, part))
  ) {
    throw new SplitError("cannot-spread");
  }

  const shares = runningShares(
    charge.minor < 0 ? -left.minor : left.minor,
    parts.map(({ minor }) => minor),
  );
  return parts.map(({ minor, currency }, index) => ({
    minor: minor + shares[index],
    currency,
  }));
}
