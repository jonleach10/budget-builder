import { currencyFor } from "@/features/budget/budget";
import { monthOf } from "@/features/budget/compareBudget";
import { needsReview } from "@/features/categorize/needsReview";
import type { TransactionType } from "@/features/categorize/transactionType";
import { inPositionOrder } from "@/lib/ordering";
import { sumMinor, type Money } from "@/lib/money";
import { TripError } from "./errors";

const USD = currencyFor("US");

/** One of the trip's rows, or one part of a split one. `countRows` gives its counted amount in USD. */
export type TripRow = {
  /** The bank row's, which every part of it shares. */
  id: string;
  /** Only on a part, and its own. Null, as `partsInPlace` gives it, is a whole row too. */
  partId?: string | null;
  postedOn: string;
  type: string | null;
  /** The budget's category, which a row needs before it counts. */
  category: string | null;
  hidden: boolean;
  tripCategoryId: string | null;
  countedBase: Money;
  /** False for a row on an account that US Only hides. */
  onShownAccount: boolean;
};

export type TripCategory = {
  id: string;
  name: string;
  position: number;
  /** USD minor units, or null with no planned amount. */
  plannedMinor: number | null;
};

/** Amounts are USD minor units. Money out is positive, so a refund lowers them. */
export type TripCategoryTotal = {
  /** Null, with a null name, for the rows that have no trip category. */
  categoryId: string | null;
  name: string | null;
  spent: number;
  planned: number | null;
  left: number | null;
};

type TripMonth = {
  month: string;
  total: number;
  /** Bank rows, so two parts of one are one row. */
  rows: number;
  /** What `lineIdOf` gives for each line of the month, the ones not in the total included. */
  lineIds: string[];
};

export type TripTotals = {
  total: number;
  /** The sum of the planned amounts that are set, or null with none. */
  planned: number | null;
  left: number | null;
  byCategory: TripCategoryTotal[];
  byMonth: TripMonth[];
  /** Bank rows listed, and the ones with something in the total. */
  rows: number;
  countedRows: number;
  /**
   * Listed but not counted: in review, or no longer Spending. A part is counted
   * by itself, because another part of its row can be in the total.
   */
  notInTotal: { rows: number; parts: number };
  /** Bank rows left out because their account is hidden. */
  onHiddenAccounts: number;
};

/** What tells one line of a trip from another: a part's own ID, or its row's. */
export function lineIdOf({ id, partId }: Pick<TripRow, "id" | "partId">): string {
  return partId ?? id;
}

/** A whole row has a null part ID or none at all, by who made it. */
function isPart({ partId }: Pick<TripRow, "partId">): boolean {
  return partId != null;
}

/** Whether a listed row is in the total. */
export function countsInTrip(
  row: Pick<TripRow, "type" | "category" | "hidden">,
): boolean {
  const type = row.type as TransactionType | null;
  return type === "spending" && !needsReview({ ...row, type });
}

function bankRows(rows: readonly Pick<TripRow, "id">[]): number {
  return new Set(rows.map(({ id }) => id)).size;
}

function spentOn(rows: readonly TripRow[]): number {
  return sumMinor(rows.map(({ countedBase }) => -countedBase.minor));
}

function leftOf(planned: number | null, spent: number): number | null {
  return planned === null ? null : sumMinor([planned, -spent]);
}

/** Throws on a row that would otherwise drop out of a total unseen. */
function assertRows(
  rows: readonly TripRow[],
  categories: readonly TripCategory[],
): void {
  const ids = new Set(categories.map(({ id }) => id));
  for (const { countedBase, tripCategoryId } of rows) {
    if (countedBase.currency !== USD) throw new TripError("not-in-usd");
    if (tripCategoryId !== null && !ids.has(tripCategoryId)) {
      throw new TripError("unknown-trip-category");
    }
  }
}

function categoryTotals(
  counted: readonly TripRow[],
  categories: readonly TripCategory[],
): TripCategoryTotal[] {
  const totals: TripCategoryTotal[] = inPositionOrder(categories).map(
    ({ id, name, plannedMinor }) => {
      const spent = spentOn(
        counted.filter(({ tripCategoryId }) => tripCategoryId === id),
      );
      return {
        categoryId: id,
        name,
        spent,
        planned: plannedMinor,
        left: leftOf(plannedMinor, spent),
      };
    },
  );

  const loose = counted.filter(({ tripCategoryId }) => tripCategoryId === null);
  if (loose.length > 0) {
    totals.push({
      categoryId: null,
      name: null,
      spent: spentOn(loose),
      planned: null,
      left: null,
    });
  }
  return totals;
}

function monthTotals(listed: readonly TripRow[]): TripMonth[] {
  const byMonth = new Map<string, TripRow[]>();
  for (const row of listed) {
    const month = monthOf(row.postedOn);
    const rows = byMonth.get(month);
    if (rows === undefined) byMonth.set(month, [row]);
    else rows.push(row);
  }

  return [...byMonth.keys()].sort().map((month) => {
    const rows = byMonth.get(month) ?? [];
    return {
      month,
      total: spentOn(rows.filter(countsInTrip)),
      rows: bankRows(rows),
      lineIds: rows.map(lineIdOf),
    };
  });
}

/**
 * A trip's totals in USD, across months, accounts and both country budgets. Each
 * row is in the month it posted, whenever the money for it came back. A split
 * row's parts add up by themselves, because the others can be in no trip, and
 * wherever rows are counted, it's one row.
 */
export function tripTotals({
  rows,
  categories,
}: {
  rows: readonly TripRow[];
  categories: readonly TripCategory[];
}): TripTotals {
  assertRows(rows, categories);

  const visible = rows.filter(({ hidden }) => !hidden);
  const listed = visible.filter(({ onShownAccount }) => onShownAccount);
  const counted = listed.filter(countsInTrip);
  const notCounted = listed.filter((row) => !countsInTrip(row));

  const total = spentOn(counted);
  const amounts = categories.flatMap(({ plannedMinor }) =>
    plannedMinor === null ? [] : [plannedMinor],
  );
  const planned = amounts.length === 0 ? null : sumMinor(amounts);

  return {
    total,
    planned,
    left: leftOf(planned, total),
    byCategory: categoryTotals(counted, categories),
    byMonth: monthTotals(listed),
    rows: bankRows(listed),
    countedRows: bankRows(counted),
    notInTotal: {
      rows: notCounted.filter((row) => !isPart(row)).length,
      parts: notCounted.filter(isPart).length,
    },
    onHiddenAccounts: bankRows(visible.filter(({ onShownAccount }) => !onShownAccount)),
  };
}
