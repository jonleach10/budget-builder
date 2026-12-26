import { needsReview } from "@/features/categorize/needsReview";
import { forTextMatch, hasText } from "@/features/categorize/text";
import type { TransactionType } from "@/features/categorize/transactionType";
import { addDays } from "@/features/fx/dates";
import type { Money } from "@/lib/money";
import { inPositionOrder } from "@/lib/ordering";
import type { SplitPart } from "./splitRows";

/** The charge being split. */
type Bill = {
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
type History = {
  rows: readonly ShopRow[];
  parts: readonly SplitPart[];
};

/** What the owner chose for a part. A Personal part has no category. */
type PartChoice = Pick<SplitPart, "type" | "category">;

type SuggestedPart = Pick<SplitPart, "name" | "amount"> & PartChoice;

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

/** Only a row the owner or the app has sorted says what a purchase was. */
function partOfWholeRow(row: ShopRow): SuggestedPart[] {
  const { hidden, category, amount, name } = row;
  const type = row.type as TransactionType | null;
  if (type !== "spending" && type !== "personal") return [];
  if (needsReview({ hidden, type, category })) return [];
  return [{ name, amount, type, category }];
}

/**
 * Earlier bills like this one, newest first. A bill on the same day counts, so
 * its purchases aren't suggested twice.
 */
function earlierBills(bill: Bill, { rows, parts }: History): PastBill[] {
  return rows
    .filter(
      (row) =>
        row.id !== bill.id &&
        !row.hidden &&
        row.postedOn <= bill.postedOn &&
        row.amount.currency === bill.amount.currency &&
        row.amount.minor < 0 === bill.amount.minor < 0,
    )
    .sort((a, b) => {
      if (a.postedOn !== b.postedOn) return a.postedOn > b.postedOn ? -1 : 1;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    })
    .map((row) => ({
      postedOn: row.postedOn,
      parts:
        row.type === "split"
          ? inPositionOrder(
              parts.filter(({ transactionId }) => transactionId === row.id),
            ).map(({ name, amount, type, category }) => ({
              name,
              amount,
              type,
              category,
            }))
          : partOfWholeRow(row),
    }));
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

type Seen = { last: SuggestedPart; dates: string[] };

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
export function suggestParts(bill: Bill, history: History): PartSuggestions {
  const suggestions: PartSuggestions = { filledIn: [], offered: [] };

  for (const { last, dates } of purchasesOn(earlierBills(bill, history))) {
    const [lastSeen] = dates;
    const isMonthlyDue = isApart(lastSeen, bill.postedOn, MONTH_APART);
    const isYearlyDue = isApart(lastSeen, bill.postedOn, YEAR_APART);
    if (!isMonthlyDue && !isYearlyDue) continue;

    // Never filled in by the yearly days: a monthly one that ended a year ago
    // is due by them too.
    const isFilledIn =
      isMonthlyDue && dates.some((date) => isApart(date, lastSeen, MONTH_APART));
    suggestions[isFilledIn ? "filledIn" : "offered"].push(last);
  }
  return suggestions;
}

/** What a name was last sorted as on an earlier bill, however long ago. */
export function choiceForName(
  name: string,
  bill: Bill,
  history: History,
): PartChoice | null {
  if (!hasText(name)) return null;

  const wanted = sameName(name);
  const used = earlierBills(bill, history)
    .flatMap(({ parts }) => parts)
    .find((part) => hasText(part.name) && sameName(part.name) === wanted);
  return used === undefined
    ? null
    : { type: used.type, category: used.category };
}
