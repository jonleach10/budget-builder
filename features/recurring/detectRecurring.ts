import type { TransactionRow } from "@/features/budget/rows";
import { merchantKey } from "@/features/categorize/pastCategories";
import { addDays } from "@/features/fx/dates";
import { rowTitle, type RowTitle } from "@/features/transactions/rowTitle";
import { sumMinor, type Money } from "@/lib/money";
import { daysBetween, middleDay, nextMonthly, yearAfter } from "./calendar";

/**
 * Finds the charges that come every month or every year, from stored rows and today's
 * date alone. Nothing here reads the clock, fetches or stores.
 */

/** A stored row, with what its merchant key is worked out from. A split one is whole. */
export type RecurringRow = Omit<TransactionRow, "parts"> & {
  ppd_id: string | null;
  ordering_party_id: string | null;
  possible_duplicate: boolean;
};

type Cadence = "monthly" | "yearly";

type Status =
  | "expected"
  /** The date has passed, and the account's rows don't reach it yet. */
  | "not-imported"
  /** The account's rows go past the date, with no charge. */
  | "missed"
  | "stopped";

/** One merchant's charges on one account. Every amount is positive, for money out. */
export type RecurringSeries = {
  /** The account and the merchant key. */
  key: string;
  accountId: string;
  cadence: Cadence;
  latest: RowTitle & {
    id: string;
    postedOn: string;
    amount: Money;
    type: string | null;
    categoryId: string | null;
  };
  /** The amount moves from charge to charge, so the yearly cost is an estimate. */
  varies: boolean;
  nextExpected: string;
  status: Status;
  /**
   * Not imported, while another account's rows go past the day it would have stopped.
   * Its account may have ended, such as a card that was replaced, and the same charge can
   * be on the new one. When no account goes that far, only an import is missing.
   */
  outOfDate: boolean;
  priceChange: { from: Money; to: Money } | null;
  /** Missed, or a price change that's still news. */
  needsLook: boolean;
  yearly: Money;
  /** The same from the USD amounts locked on the charges. */
  yearlyBase: Money;
  /** In the yearly total: it hasn't stopped, isn't out of date, and its latest charge has a type. */
  counted: boolean;
};

type CadenceRule = {
  cadence: Cadence;
  /** The days allowed from one charge to the next, both included. */
  shortest: number;
  longest: number;
  fewestCharges: number;
  /** How many days after its date a charge can still come. */
  tolerance: number;
};

const MONTHLY: CadenceRule = {
  cadence: "monthly",
  shortest: 25,
  longest: 35,
  fewestCharges: 3,
  tolerance: 5,
};

const YEARLY: CadenceRule = {
  cadence: "yearly",
  shortest: 350,
  longest: 380,
  fewestCharges: 2,
  tolerance: 15,
};

/** A yearly charge has stopped this many days after its date, not after a second year. */
const YEARLY_STOPPED_DAYS = 60;

/** A yearly price change is news for about a month. A monthly one is until the next charge. */
const YEARLY_NEWS_DAYS = 30;

/**
 * How far back to read: three yearly gaps at their widest. With two, a yearly charge
 * would leave the page about when it's missed, because its first charge drops out.
 */
export const READ_DAYS = 3 * YEARLY.longest;

/** How many of the latest charges say whether the price is fixed. */
const PRICE_CHARGES = 6;

const MONTHS_A_YEAR = 12;

/** The types that are never a charge. A split row is one charge, at what the bank took. */
const NOT_CHARGES: ReadonlySet<string | null> = new Set([
  "transfer",
  "saved",
  "income",
  "reimbursement",
]);

function isCharge(row: RecurringRow): boolean {
  return (
    row.amount_minor < 0 &&
    !row.hidden &&
    !row.possible_duplicate &&
    !NOT_CHARGES.has(row.type)
  );
}

/**
 * The charges of each merchant on each account, by the merchant key as it is. A row with
 * no key is in none. The account is part of it, so a series has one currency.
 */
function chargesBySeries(rows: readonly RecurringRow[]): Map<string, RecurringRow[]> {
  const series = new Map<string, RecurringRow[]>();
  for (const row of rows.filter(isCharge)) {
    const merchant = merchantKey({
      ppdId: row.ppd_id ?? undefined,
      orderingPartyId: row.ordering_party_id ?? undefined,
      description: row.description,
    });
    if (merchant === undefined) continue;
    const key = `${row.account_id} ${merchant}`;
    const charges = series.get(key) ?? [];
    charges.push(row);
    series.set(key, charges);
  }
  return series;
}

/**
 * Oldest first, and once for each date and amount. A possible duplicate loses its flag
 * when the owner dismisses it, and its twin would then end the series.
 */
function inOrder(charges: readonly RecurringRow[]): RecurringRow[] {
  const seen = new Set<string>();
  return [...charges]
    .sort((a, b) => a.posted_on.localeCompare(b.posted_on) || a.id.localeCompare(b.id))
    .filter(({ posted_on, amount_minor }) => {
      const charge = `${posted_on} ${amount_minor}`;
      if (seen.has(charge)) return false;
      seen.add(charge);
      return true;
    });
}

/** The days from the charge before this one. */
function gapTo(charges: readonly RecurringRow[], index: number): number {
  return daysBetween(charges[index - 1].posted_on, charges[index].posted_on);
}

/** Where the charges with only allowed gaps between them start, going back from `end`. */
function startOfRow(charges: readonly RecurringRow[], end: number, rule: CadenceRule): number {
  let start = end;
  while (start > 0) {
    const gap = gapTo(charges, start);
    if (gap < rule.shortest || gap > rule.longest) break;
    start -= 1;
  }
  return start;
}

/** Whether the gap is longer than usual, but no longer than one missed payment leaves. */
function isOneLate(gap: number, { cadence, longest }: CadenceRule): boolean {
  return cadence === "monthly" && gap > longest && gap <= 2 * longest;
}

/** Whether the gap is two usual ones, as one missed payment leaves. */
function isTwoCycles(gap: number, { shortest, longest }: CadenceRule): boolean {
  return gap >= 2 * shortest && gap <= 2 * longest;
}

/**
 * The last charge before a break at `start` that one late or missed payment explains, or
 * null. The late one can be the charge at `start`, or the one before it: the next one on
 * its usual day then comes too soon after it, and two cycles after the last usual one.
 */
function lastBefore(charges: readonly RecurringRow[], start: number, rule: CadenceRule): number | null {
  if (isOneLate(gapTo(charges, start), rule)) return start - 1;
  if (start < 2 || !isOneLate(gapTo(charges, start - 1), rule)) return null;
  const overTheLateOne = daysBetween(charges[start - 2].posted_on, charges[start].posted_on);
  return isTwoCycles(overTheLateOne, rule) ? start - 2 : null;
}

/**
 * The charges up to the latest with only allowed gaps between them. Two charges in one
 * cycle end it, so a shop visited often is never monthly. A monthly charge carries on over
 * one late or missed payment when enough came in a row before it, which one that comes
 * every two months never has. With fewer before it, it starts over. What came before a
 * longer break is left out, so a restarted charge goes by its new run.
 */
function runOf(charges: readonly RecurringRow[], rule: CadenceRule): RecurringRow[] {
  let start = startOfRow(charges, charges.length - 1, rule);
  while (start > 0) {
    const last = lastBefore(charges, start, rule);
    if (last === null) break;
    const earlier = startOfRow(charges, last, rule);
    if (last + 1 - earlier < rule.fewestCharges) break;
    start = earlier;
  }
  return charges.slice(start);
}

/** Within 2% of the earlier amount, which a subscription in another currency moves by. */
function samePrice(earlier: number, later: number): boolean {
  return Math.abs(later - earlier) * 50 <= earlier;
}

type Prices = { varies: boolean; changed: boolean };

/**
 * A price that moved once is a fixed one that changed. It's news while the changed charge
 * is the latest. A price that moved more than once lately is one that varies. The first
 * charge can be a trial at its own price, so once there are enough others, the step from
 * it isn't a move. A yearly charge is never called varying: its latest amount is the best
 * guess at the next.
 */
function pricesOf(amounts: readonly number[], cadence: Cadence): Prices {
  const settled = amounts.length > MONTHLY.fewestCharges ? amounts.slice(1) : amounts;
  const recent = settled.slice(-PRICE_CHARGES);
  const moves = recent.slice(1).map((amount, index) => !samePrice(recent[index], amount));
  const varies = cadence === "monthly" && moves.filter(Boolean).length > 1;
  return { varies, changed: !varies && moves[moves.length - 1] };
}

/** Twelve times the amount, which throws rather than pass what a number can hold. */
function timesTwelve(minor: number): number {
  return sumMinor(Array.from({ length: MONTHS_A_YEAR }, () => minor));
}

/** Rounded half up, in whole minor units. */
function divided(total: number, count: number): number {
  const rest = total % count;
  return (total - rest) / count + (rest * 2 >= count ? 1 : 0);
}

/** What a year costs at these amounts, oldest first: a forecast at the latest price. */
function yearlyCost(amounts: readonly number[], cadence: Cadence, varies: boolean): number {
  const latest = amounts[amounts.length - 1];
  if (cadence === "yearly") return latest;
  if (!varies) return timesTwelve(latest);
  const year = amounts.slice(-MONTHS_A_YEAR);
  return divided(timesTwelve(sumMinor(year)), year.length);
}

type Dates = { next: string; stoppedAfter: string };

/**
 * The date the latest monthly charge was for. A late one was for the usual day it missed,
 * so the next isn't a month after it. From two cycles on, it was for the later day.
 */
function paidFor(dates: readonly string[], usualDay: number, rule: CadenceRule): string {
  const [before, latest] = dates.slice(-2);
  const gap = daysBetween(before, latest);
  return isOneLate(gap, rule) && !isTwoCycles(gap, rule) ? nextMonthly(before, usualDay) : latest;
}

function datesOf(run: readonly RecurringRow[], rule: CadenceRule): Dates {
  const { cadence, tolerance } = rule;
  const dates = run.map(({ posted_on }) => posted_on);
  const latest = dates[dates.length - 1];
  if (cadence === "yearly") {
    const next = yearAfter(latest);
    return { next, stoppedAfter: addDays(next, YEARLY_STOPPED_DAYS) };
  }
  // The last three alone, because a charge every 28 days moves back a little each month.
  const usualDay = middleDay(dates.slice(-MONTHLY.fewestCharges));
  const next = nextMonthly(paidFor(dates, usualDay, rule), usualDay);
  return { next, stoppedAfter: addDays(nextMonthly(next, usualDay), tolerance) };
}

/**
 * A charge is only missed on a date the account's rows go past. Until then, a week without
 * an import would look like a dozen failed payments.
 */
function statusOf(
  { next, stoppedAfter }: Dates,
  tolerance: number,
  { covered, today }: { covered: string; today: string },
): Status {
  const latestDay = addDays(next, tolerance);
  if (covered > stoppedAfter) return "stopped";
  if (covered > latestDay) return "missed";
  return today > latestDay ? "not-imported" : "expected";
}

/** The newest day each account has a row on. A hidden row shows that the statement got there too. */
function coveredDays(rows: readonly RecurringRow[]): Map<string, string> {
  const covered = new Map<string, string>();
  for (const { account_id, posted_on } of rows) {
    if (posted_on > (covered.get(account_id) ?? "")) covered.set(account_id, posted_on);
  }
  return covered;
}

function toSeries(
  key: string,
  run: readonly RecurringRow[],
  rule: CadenceRule,
  /** How far the account's own rows go, and the rows of the account that goes furthest. */
  days: { covered: string; furthest: string; today: string },
): RecurringSeries {
  const { cadence, tolerance } = rule;
  const latest = run[run.length - 1];
  const { currency, base_currency } = latest;
  const amounts = run.map(({ amount_minor }) => -amount_minor);
  const { varies, changed } = pricesOf(amounts, cadence);
  const dates = datesOf(run, rule);
  const status = statusOf(dates, tolerance, days);
  const outOfDate = status === "not-imported" && days.furthest > dates.stoppedAfter;
  const isCurrent = status !== "stopped" && !outOfDate;
  const isNews =
    cadence === "monthly" || days.today <= addDays(latest.posted_on, YEARLY_NEWS_DAYS);
  const money = (minor: number): Money => ({ minor, currency });
  const [before, now] = amounts.slice(-2);

  return {
    key,
    accountId: latest.account_id,
    cadence,
    latest: {
      ...rowTitle(latest),
      id: latest.id,
      postedOn: latest.posted_on,
      amount: money(now),
      type: latest.type,
      categoryId: latest.category_id,
    },
    varies,
    nextExpected: dates.next,
    status,
    outOfDate,
    priceChange: changed ? { from: money(before), to: money(now) } : null,
    needsLook: status === "missed" || (changed && isNews && isCurrent),
    yearly: money(yearlyCost(amounts, cadence, varies)),
    yearlyBase: {
      minor: yearlyCost(run.map((row) => -row.base_amount_minor), cadence, varies),
      currency: base_currency,
    },
    counted: isCurrent && latest.type !== null,
  };
}

/** `rows` are every row since `READ_DAYS` ago, hidden ones too, on the accounts to look at. */
export function detectRecurring(
  rows: readonly RecurringRow[],
  today: string,
): RecurringSeries[] {
  const coveredOn = coveredDays(rows);
  const furthest = [...coveredOn.values()].sort().at(-1) ?? "";
  return [...chargesBySeries(rows)].flatMap(([key, found]) => {
    const charges = inOrder(found);
    for (const rule of [MONTHLY, YEARLY]) {
      const run = runOf(charges, rule);
      if (run.length < rule.fewestCharges) continue;
      const covered = coveredOn.get(run[0].account_id) ?? "";
      return [toSeries(key, run, rule, { covered, furthest, today })];
    }
    return [];
  });
}
