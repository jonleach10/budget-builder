import { needsReview } from "@/features/categorize/needsReview";
import { forTextMatch, hasText } from "@/features/categorize/text";
import type { TransactionType } from "@/features/categorize/transactionType";
import { addDays } from "@/features/fx/dates";
import type { Money } from "@/lib/money";
import { inPositionOrder } from "@/lib/ordering";
import type { SplitPart } from "./splitRows";

/** The charge being split. */
export type Bill = {
  id: string;
  postedOn: string;
  /** The bank's amount. Negative means money out. */
  amount: Money;
};

/** A bank row from the same shop, split or not. */
export type ShopRow = Bill & {
  type: string | null;
  category: string | null;
  hidden: boolean;
  /** The owner's label. */
  name: string | null;
};

/** The shop's rows, and the parts of the ones that are split. */
export type ShopHistory = {
  rows: readonly ShopRow[];
  parts: readonly SplitPart[];
};

/** What the owner chose for a part. A Personal part has no category. */
export type PartChoice = Pick<SplitPart, "type" | "category">;

export type SuggestedPart = Pick<SplitPart, "name" | "amount"> & PartChoice;

type PartSuggestions = {
  /** On the bill a month before this one, and on one a month before that. */
  filledIn: SuggestedPart[];
  /** Due, with less behind it. The owner adds it or leaves it. */
  offered: SuggestedPart[];
};

type PastBill = { postedOn: string; parts: SuggestedPart[] };

/** Days between two bills with the same purchase, both ends included. */
type Gap = { from: number; to: number };
const MONTH_APART: Gap = { from: 25, to: 35 };
const YEAR_APART: Gap = { from: 350, to: 380 };

function isApart(earlier: string, later: string, { from, to }: Gap): boolean {
  return earlier >= addDays(later, -to) && earlier <= addDays(later, -from);
}

/**
 * The one purchase a row that was never split stands for: a row the owner or the
 * app has sorted, with a label. Without one it can hold several purchases, such as
 * a week's groceries, and is never a part of another bill.
 */
function partOfWholeRow(row: ShopRow): SuggestedPart[] {
  const { hidden, category, amount, name } = row;
  const type = row.type as TransactionType | null;
  if (!hasText(name)) return [];
  if (type !== "spending" && type !== "personal") return [];
  if (needsReview({ hidden, type, category })) return [];
  return [{ name, amount, type, category }];
}

/** The shop's other rows that say anything about this bill, newest first. */
function otherRows(bill: Bill, rows: readonly ShopRow[]): ShopRow[] {
  return rows
    .filter(
      (row) =>
        row.id !== bill.id &&
        !row.hidden &&
        row.amount.currency === bill.amount.currency,
    )
    .sort((a, b) => {
      if (a.postedOn !== b.postedOn) return a.postedOn > b.postedOn ? -1 : 1;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });
}

function partsOn(row: ShopRow, parts: readonly SplitPart[]): SuggestedPart[] {
  if (row.type !== "split") return partOfWholeRow(row);
  return inPositionOrder(
    parts.filter(({ transactionId }) => transactionId === row.id),
  ).map(({ name, amount, type, category }) => ({ name, amount, type, category }));
}

/** The shop's bills on some days, newest first: charges for a charge, refunds for a refund. */
function billsOn(
  bill: Bill,
  { rows, parts }: ShopHistory,
  isWanted: (postedOn: string) => boolean,
): PastBill[] {
  return otherRows(bill, rows)
    .filter(
      (row) =>
        isWanted(row.postedOn) && row.amount.minor < 0 === bill.amount.minor < 0,
    )
    .map((row) => ({ postedOn: row.postedOn, parts: partsOn(row, parts) }));
}

/** A bill on the same day counts, so its purchases aren't suggested twice. */
function earlierBills(bill: Bill, history: ShopHistory): PastBill[] {
  return billsOn(bill, history, (postedOn) => postedOn <= bill.postedOn);
}

/**
 * The purchases on a later bill that's too soon to be next month's. Review goes
 * newest first, so this month's purchase can have been split there already.
 */
function boughtSince(bill: Bill, history: ShopHistory): ReadonlySet<string> {
  const last = addDays(bill.postedOn, MONTH_APART.from - 1);
  const bills = billsOn(
    bill,
    history,
    (postedOn) => postedOn > bill.postedOn && postedOn <= last,
  );
  return new Set(bills.flatMap(({ parts }) => parts.map(purchaseKey)));
}

function sameName(name: string): string {
  return forTextMatch(name).trim();
}

/** Equal for the same purchase. With no name, only the same figures match. */
function purchaseKey({ name, amount, type, category }: SuggestedPart): string {
  return JSON.stringify(
    hasText(name) ? [sameName(name)] : [amount.minor, type, category],
  );
}

type Seen = {
  last: SuggestedPart;
  dates: string[];
};

/** Each purchase as it last was, with the dates of its bills, newest first. */
function purchasesOn(bills: readonly PastBill[]): Seen[] {
  const purchases = new Map<string, Seen>();
  for (const { postedOn, parts } of bills) {
    for (const part of parts) {
      const key = purchaseKey(part);
      const seen = purchases.get(key);
      if (seen === undefined) purchases.set(key, { last: part, dates: [postedOn] });
      else seen.dates.push(postedOn);
    }
  }
  return [...purchases.values()];
}

/**
 * The parts to start a split from, by what the shop's earlier bills held.
 *
 * It goes by dates, never by which remembered amounts add up to the charge,
 * because many combinations share a total. Give it the shop's rows alone.
 */
export function suggestParts(bill: Bill, history: ShopHistory): PartSuggestions {
  const suggestions: PartSuggestions = { filledIn: [], offered: [] };
  const since = boughtSince(bill, history);

  for (const { last, dates } of purchasesOn(earlierBills(bill, history))) {
    // A split needs two parts, so each one is smaller than the charge.
    if (Math.abs(last.amount.minor) >= Math.abs(bill.amount.minor)) continue;
    if (since.has(purchaseKey(last))) continue;

    const [lastSeen] = dates;
    const isMonthlyDue = isApart(lastSeen, bill.postedOn, MONTH_APART);
    const isYearlyDue = isApart(lastSeen, bill.postedOn, YEAR_APART);
    if (!isMonthlyDue && !isYearlyDue) continue;

    // Never filled in by the yearly days: a monthly one that ended a year ago
    // is due by them too.
    const isFilledIn =
      isMonthlyDue &&
      dates.some((date) => isApart(date, lastSeen, MONTH_APART));
    suggestions[isFilledIn ? "filledIn" : "offered"].push(last);
  }
  return suggestions;
}

/**
 * What a name the owner types was sorted as on another of the shop's bills: the
 * newest earlier one that has it, else the nearest later one. Later ones count
 * because Review goes newest first, and a refund and its charge teach each other.
 */
export function choiceForName(
  name: string,
  bill: Bill,
  history: ShopHistory,
): PartChoice | null {
  if (!hasText(name)) return null;

  const wanted = sameName(name);
  const rows = otherRows(bill, history.rows);
  const earlier = rows.filter(({ postedOn }) => postedOn <= bill.postedOn);
  const later = rows.filter(({ postedOn }) => postedOn > bill.postedOn).reverse();
  const used = [...earlier, ...later]
    .flatMap((row) => partsOn(row, history.parts))
    .find((part) => hasText(part.name) && sameName(part.name) === wanted);
  return used === undefined
    ? null
    : { type: used.type, category: used.category };
}

/** The dates of the bills up to this one that a suggested purchase was on, newest first. */
export function datesSeen(
  purchase: SuggestedPart,
  bill: Bill,
  history: ShopHistory,
): string[] {
  const seen = purchasesOn(earlierBills(bill, history)).find(({ last }) =>
    isSamePurchase(last, purchase),
  );
  return seen === undefined ? [] : [...new Set(seen.dates)];
}

/** By name, or by amount and category when neither has one. */
export function isSamePurchase(a: SuggestedPart, b: SuggestedPart): boolean {
  return purchaseKey(a) === purchaseKey(b);
}

/** The names the shop's bills gave their purchases, each once and as last written. */
export function namesUsed(bill: Bill, history: ShopHistory): string[] {
  const names = new Map<string, string>();
  for (const row of otherRows(bill, history.rows)) {
    for (const { name } of partsOn(row, history.parts)) {
      if (hasText(name) && !names.has(sameName(name))) names.set(sameName(name), name);
    }
  }
  return [...names.values()].sort((a, b) => a.localeCompare(b));
}
