import { addMonths, monthName } from "@/features/budget/months";
import type { CategorySource } from "@/features/categorize/pastCategories";
import type { TransactionType } from "@/features/categorize/transactionType";

/** The months the share covers: the current month and the 11 before it. */
export const SHARE_MONTHS = 12;

/** All the share reads of a row: no amount and no bank text. */
export type ShareRow = {
  posted_on: string;
  type: TransactionType | null;
  category_source: CategorySource | null;
};

/** Each part rounded on its own from the counts, so they can miss 100 by a point. */
export type SharePercents = {
  sorted: number;
  rule: number;
  pastCategory: number;
  bankType: number;
  manual: number;
};

export type MonthShare = {
  /** As YYYY-MM. */
  month: string;
  /** Spending rows with a category, posted in the month. */
  counted: number;
  /** Of those, the rows whose category came from anything but the owner's choice. */
  sorted: number;
  /** Null when nothing was counted, so the screen never shows 0%. */
  percents: SharePercents | null;
};

export type AutoShare = {
  /** Newest first, the current month at the start. */
  months: MonthShare[];
  /** False when no month has anything to count. */
  anyCounted: boolean;
};

/** The parts of the share, in the order the bar and the table show them. */
export const SORTED_PARTS = [
  { key: "rule", label: "Rule" },
  { key: "pastCategory", label: "Past Category" },
  { key: "bankType", label: "Bank Type" },
] as const satisfies readonly { key: keyof SharePercents; label: string }[];

/** The owner's own choice: the rest of the counted rows. */
export const MANUAL_LABEL = "Chosen by You";

type SourceCounts = Record<CategorySource, number>;

function percent(part: number, whole: number): number {
  return Math.round((part / whole) * 100);
}

function monthShare(month: string, counts: SourceCounts): MonthShare {
  const sorted = counts.rule + counts.history + counts["bank-type"];
  const counted = sorted + counts.manual;
  return {
    month,
    counted,
    sorted,
    percents:
      counted === 0
        ? null
        : {
            sorted: percent(sorted, counted),
            rule: percent(counts.rule, counted),
            pastCategory: percent(counts.history, counted),
            bankType: percent(counts["bank-type"], counted),
            manual: percent(counts.manual, counted),
          },
  };
}

/**
 * How much of each month's categorized spending the app sorted on its own.
 * A Spending row counts when it has a category source, which a row has only
 * with a category: a row with no type, or Spending with no category, is waiting
 * for review and is left out. Only Spending rows have a category, so no other
 * type ever counts.
 */
export function autoShare(
  rows: readonly ShareRow[],
  currentMonth: string,
): AutoShare {
  const months = Array.from({ length: SHARE_MONTHS }, (_, index) =>
    addMonths(currentMonth, -index),
  );
  const counts = new Map<string, SourceCounts>(
    months.map((month) => [
      month,
      { manual: 0, rule: 0, history: 0, "bank-type": 0 },
    ]),
  );

  for (const row of rows) {
    if (row.type !== "spending" || row.category_source === null) continue;
    const month = counts.get(row.posted_on.slice(0, 7));
    if (month !== undefined) month[row.category_source] += 1;
  }

  const shares = months.map((month) => monthShare(month, counts.get(month)!));
  return {
    months: shares,
    anyCounted: shares.some(({ counted }) => counted > 0),
  };
}

export function rowsText(count: number): string {
  return `${count.toLocaleString("en-US")} ${count === 1 ? "row" : "rows"}`;
}

/** Such as "36 of 46 rows so far": the current month's share will still move. */
export function sortedOfCounted(share: MonthShare, current: boolean): string {
  const text = `${share.sorted.toLocaleString("en-US")} of ${rowsText(share.counted)}`;
  return current ? `${text} so far` : text;
}

/** The parts as text, for a phone, where the table's columns don't fit. */
export function partsText(percents: SharePercents): string {
  return SORTED_PARTS.map(({ key, label }) => `${label} ${percents[key]}%`).join(
    " · ",
  );
}

/** What the split bar shows, for a screen reader. */
export function splitLabel(month: string, percents: SharePercents): string {
  const parts = [
    ...SORTED_PARTS.map(({ key, label }) => `${label.toLowerCase()} ${percents[key]}%`),
    `${MANUAL_LABEL.toLowerCase()} ${percents.manual}%`,
  ];
  return `${monthName(month)}: ${parts.join(", ")}`;
}
