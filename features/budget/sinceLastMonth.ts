import { needsReview } from "@/features/categorize/needsReview";
import {
  averageRate,
  splitCurrencyEffect,
  type MonthSpent,
} from "@/features/fx/currencyEffect";
import { formatMoney, sumMinor } from "@/lib/money";
import { currencyFor } from "./budget";
import { addMonths, monthName, nameOf } from "./months";
import type { LedgerRow } from "./rows";
import { monthOf, monthSpent } from "./viewFigures";

/** One part of the change, as text. */
type ChangeLine = {
  label: string;
  caption: string | null;
  amount: string;
  /** A line of $0.00 is there to say why, so it's muted. */
  isZero: boolean;
};

/** The change itself, and its parts when there's more than one. */
type ShownChange = {
  /** While the month isn't over. It comes before the figure. */
  soFar: string | null;
  amount: string;
  caption: string;
  lines: ChangeLine[];
  /** Says that a country has nothing in one of the months, or in both. */
  leftOut: string | null;
  /** What the euro rate did, in words. */
  hint: string | null;
};

/** The Since Last Month card on Combined, as text. */
export type SinceLastMonth = {
  comparedWith: string;
  /** Null when there's nothing to compare, and `message` says why. */
  change: ShownChange | null;
  message: string | null;
  /** Last month's rows that aren't counted, which make this month look dearer. */
  review: string | null;
};

type Months = { month: string; last: string; current: string };

function money(minor: number): string {
  return formatMoney({ minor, currency: currencyFor("US") });
}

/** With a plus sign above zero, because it's a change and not an amount. */
function signed(minor: number): string {
  return `${minor > 0 ? "+" : ""}${money(minor)}`;
}

/** Such as $1.0520, from ten-thousandths of a dollar. */
function rateText(rate: number): string {
  const digits = String(rate).padStart(5, "0");
  return `$${digits.slice(0, -4)}.${digits.slice(-4)}`;
}

function line(label: string, minor: number, caption: string | null = null): ChangeLine {
  return { label, caption, amount: signed(minor), isZero: minor === 0 };
}

function hasNone({ us, germany }: MonthSpent): boolean {
  return us === null && germany === null;
}

/** Last month's rows with no type or no category, on both countries' accounts. */
function reviewLine(ledger: readonly LedgerRow[], last: string): string | null {
  // The ledger has no hidden rows, because toLedger left them out.
  const count = ledger.filter(
    (row) => monthOf(row) === last && needsReview({ ...row, hidden: false }),
  ).length;
  if (count === 0) return null;
  if (count === 1) return `1 row in ${nameOf(last)} needs review and isn't counted.`;
  return `${count.toLocaleString("en-US")} rows in ${nameOf(last)} need review and aren't counted.`;
}

function captionFor(change: number, lastSpent: number, { month, last, current }: Months): string {
  const spent = month >= current ? "Spent so far" : "Spent";
  const compared =
    change === 0 ? "the same as" : `${change > 0 ? "higher" : "lower"} than`;
  return `${spent} is ${compared} in ${nameOf(last)}, when it was ${money(lastSpent)}.`;
}

/** The rates behind the currency effect, or which month has none. */
function ratesCaption(rate: number | null, lastRate: number | null, { month, last }: Months): string {
  if (lastRate === null) {
    return `No Germany spending is counted in ${nameOf(last)}, so there's no rate to compare with.`;
  }
  if (rate === null) {
    return `No Germany spending is counted in ${nameOf(month)}, so the rate had nothing to change.`;
  }
  return `The euro averaged ${rateText(rate)} in ${nameOf(month)} and ${rateText(lastRate)} in ${nameOf(last)}.`;
}

/**
 * €100.00, the fewest euros in each month to say which way the rate went. The rates
 * come from dollars rounded to the cent at import. On a row of €1.10 that cent moves
 * the rate by more than a month often does.
 */
const ENOUGH_EUROS = 10_000;

const eurosIn = ({ germany }: MonthSpent): number => germany?.bank.eur ?? 0;

/**
 * Says what the rate did, when the rates shown say the same. They can disagree
 * with the amount, such as in a month with more refunds than spending. Then the
 * amount stands without it.
 */
function hintFor(effect: number, now: MonthSpent, before: MonthSpent, last: string): string | null {
  const [rate, lastRate] = [averageRate(now), averageRate(before)];
  if (rate === null || lastRate === null || effect === 0) return null;
  if (Math.min(eurosIn(now), eurosIn(before)) < ENOUGH_EUROS) return null;
  if (Math.sign(effect) !== Math.sign(rate - lastRate)) return null;
  const [cost, did] = effect > 0 ? ["more", "raised"] : ["fewer", "lowered"];
  return `The euro cost ${cost} dollars than in ${nameOf(last)}, which ${did} Spent by ${money(Math.abs(effect))}.`;
}

function shownChange(now: MonthSpent, before: MonthSpent, months: Months): ShownChange {
  const { month, last, current } = months;
  const { change, usSpending, germanySpending, currencyEffect } = splitCurrencyEffect(now, before);
  const [rate, lastRate] = [averageRate(now), averageRate(before)];
  const lastSpent = sumMinor([before.us ?? 0, before.germany?.counted.usd ?? 0]);
  const hasUs = now.us !== null || before.us !== null;
  const hasGermany = now.germany !== null || before.germany !== null;
  const pricedAt =
    lastRate === null
      ? `Priced at ${nameOf(month)}'s rates`
      : `Priced at ${nameOf(last)}'s average rate`;

  return {
    soFar:
      month >= current
        ? `${nameOf(month)} isn't over, so its spending so far is compared with all of ${nameOf(last)}.`
        : null,
    amount: signed(change),
    caption: captionFor(change, lastSpent, months),
    // The US part alone would only repeat the change.
    lines: hasGermany
      ? [
          ...(hasUs ? [line("US spending", usSpending)] : []),
          line("Germany spending", germanySpending, pricedAt),
          line("Currency effect", currencyEffect, ratesCaption(rate, lastRate, months)),
        ]
      : [],
    leftOut: leftOutText(now, before, months),
    hint: hintFor(currencyEffect, now, before, last),
  };
}

/**
 * A country with none in one month can be one that isn't imported yet, and the change
 * then reads as spending less, or more. Nobody can tell that from a month with nothing
 * spent, so it only says what's counted. When it's Germany, the rates' caption says it.
 */
function leftOutText(now: MonthSpent, before: MonthSpent, { month, last }: Months): string | null {
  if (now.germany === null && before.germany === null) {
    return "No Germany spending is counted in either month, so all of it is US spending.";
  }
  if (now.us === null && before.us === null) return "No US spending is counted in either month.";
  if (now.us === null) return `No US spending is counted in ${nameOf(month)}.`;
  return before.us === null ? `No US spending is counted in ${nameOf(last)}.` : null;
}

/**
 * How much Combined's Spent changed since the month before, and what made it
 * change. Each ledger has at least its own month's rows. `lastLedger` is null
 * when last month's couldn't be read.
 */
export function buildSinceLastMonth(
  { month, current }: { month: string; current: string },
  ledger: readonly LedgerRow[],
  lastLedger: readonly LedgerRow[] | null,
): SinceLastMonth {
  const last = addMonths(month, -1);
  const comparedWith = `Combined, compared with ${monthName(last)}`;
  if (lastLedger === null) {
    return {
      comparedWith,
      change: null,
      message: `${nameOf(last)}'s rows can't be loaded, so there's nothing to compare with. Reload the page to try again.`,
      review: null,
    };
  }

  const [now, before] = [monthSpent(ledger, month), monthSpent(lastLedger, last)];
  const review = reviewLine(lastLedger, last);
  // A month with no row that counts mostly isn't imported yet, so it isn't $0.
  const empty = [...(hasNone(before) ? [last] : []), ...(hasNone(now) ? [month] : [])];
  if (empty.length > 0) {
    return {
      comparedWith,
      change: null,
      message: `No spending is counted in ${empty.map(nameOf).join(" or ")}, so there's nothing to compare.`,
      review,
    };
  }
  return {
    comparedWith,
    change: shownChange(now, before, { month, last, current }),
    message: null,
    review,
  };
}
