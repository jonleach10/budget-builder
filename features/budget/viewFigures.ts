import { hasNoCategory } from "@/features/categorize/needsReview";
import { convertMoney } from "@/features/fx/convertMoney";
import type { MonthSpent } from "@/features/fx/currencyEffect";
import { findRate, type RatesByDate } from "@/features/fx/findRate";
import { leftOverIncome } from "@/features/reimbursements/countedAmounts";
import { sumMinor, type Money } from "@/lib/money";
import { currencyFor, type Country } from "./budget";
import { combineComparisons } from "./combineComparisons";
import { compareBudget, type BudgetComparison } from "./compareBudget";
import { BudgetError } from "./errors";
import { lastMonths } from "./months";
import {
  toBudget,
  toBudgetEntries,
  type BudgetAmountRow,
  type CategoryRow,
  type LedgerRow,
} from "./rows";
import { countryOf, type BudgetView } from "./screenParams";

const USD = currencyFor("US");

export type ViewData = {
  categories: readonly CategoryRow[];
  amounts: readonly BudgetAmountRow[];
  /** The month's rows. Hidden rows have already been left out. */
  ledger: readonly LedgerRow[];
  rates: RatesByDate;
};

export type ViewComparison =
  | { status: "ready"; comparison: BudgetComparison; rate: string | null }
  | { status: "no-rate" };

export function monthOf(row: LedgerRow): string {
  return row.postedOn.slice(0, 7);
}

export function inView(row: LedgerRow, view: BudgetView): boolean {
  return view === "combined" || row.country === countryOf(view);
}

export function viewCurrency(view: BudgetView): string {
  return currencyFor(countryOf(view) ?? "US");
}

function checked(amount: Money, view: BudgetView): Money {
  if (amount.currency !== viewCurrency(view)) {
    throw new BudgetError("entry-currency-mismatch");
  }
  return amount;
}

/** The bank's amount, for showing a row: its own, or for Combined the one locked at import. */
export function bankAmountInView(row: LedgerRow, view: BudgetView): Money {
  return checked(view === "combined" ? row.base : row.amount, view);
}

/** What the row adds to the view's totals. */
export function countedInView(row: LedgerRow, view: BudgetView): Money {
  return checked(view === "combined" ? row.countedBase : row.counted, view);
}

function compareCountry(
  country: Country,
  month: string,
  { amounts, categories, ledger }: ViewData,
): BudgetComparison {
  return compareBudget(
    toBudget(amounts, month, country, categories),
    toBudgetEntries(ledger, country),
  );
}

/** Whether Spent counts the row. One with no category needs review, and stays out. */
function countsInSpent(row: LedgerRow): row is LedgerRow & { category: string } {
  return row.type === "spending" && !hasNoCategory(row.category);
}

/** Each row counts in USD at its own locked rate. */
function germanySpentUsd(
  ledger: readonly LedgerRow[],
  month: string,
): Map<string, number> {
  const outflows = new Map<string, number[]>();
  for (const row of ledger) {
    if (row.country !== "DE" || !countsInSpent(row)) continue;
    if (monthOf(row) !== month) continue;

    const values = outflows.get(row.category) ?? [];
    values.push(-countedInView(row, "combined").minor);
    outflows.set(row.category, values);
  }
  return new Map(
    [...outflows].map(([category, values]) => [category, sumMinor(values)]),
  );
}

/**
 * What Combined's Spent is made of in a month: its `us` and its German dollars
 * add up to it. The bank's amounts beside them are whole rows, for the rate. A
 * split row's parts share its ID and add up to it, so the row is put together
 * from all of them, a Personal one included.
 */
export function monthSpent(ledger: readonly LedgerRow[], month: string): MonthSpent {
  const counted = ledger.filter((row) => monthOf(row) === month && countsInSpent(row));
  const us = counted.filter(({ country }) => country === "US");
  const germany = counted.filter(({ country }) => country === "DE");
  const germanIds = new Set(germany.map(({ id }) => id));
  const booked = ledger.filter(({ id }) => germanIds.has(id));

  const spent = (rows: readonly LedgerRow[], view: BudgetView) =>
    sumMinor(rows.map((row) => -countedInView(row, view).minor));
  const size = (view: BudgetView) =>
    sumMinor(booked.map((row) => Math.abs(bankAmountInView(row, view).minor)));

  return {
    us: us.length === 0 ? null : spent(us, "us"),
    germany:
      germany.length === 0
        ? null
        : {
            counted: { eur: spent(germany, "germany"), usd: spent(germany, "combined") },
            bank: { eur: size("germany"), usd: size("combined") },
          },
  };
}

/** Reads rates already loaded. Nothing here fetches one. */
export function compareView(
  view: BudgetView,
  month: string,
  data: ViewData,
): ViewComparison {
  const country = countryOf(view);
  if (country !== null) {
    return {
      status: "ready",
      rate: null,
      comparison: compareCountry(country, month, data),
    };
  }

  const rate = findRate(data.rates, `${month}-01`);
  if (rate === undefined) return { status: "no-rate" };

  return {
    status: "ready",
    rate,
    comparison: combineComparisons(
      compareCountry("US", month, data),
      compareCountry("DE", month, data),
      (amount) => convertMoney(amount, rate, USD),
      germanySpentUsd(data.ledger, month),
    ),
  };
}

export type MonthFlows = { income: number; spending: number; saved: number };

/** What no payment uses of the month's reimbursements, which the month's income includes. */
export function leftOverInView(
  ledger: readonly LedgerRow[],
  view: BudgetView,
  month: string,
): number {
  // The ledger has no hidden rows, because toLedger left them out.
  const reimbursements = ledger
    .filter((row) => row.type === "reimbursement" && inView(row, view))
    .map((row) => ({ ...row, hidden: false }));
  return leftOverIncome(
    reimbursements,
    month,
    view === "combined"
      ? { amounts: "usd" }
      : { amounts: "own", currency: viewCurrency(view) },
  ).minor;
}

/**
 * Rows with no type stay out. Spending and saved count money out as positive,
 * so a refund lowers spending and money taken back out of savings lowers saved.
 * Income includes what no payment uses of the month's reimbursements.
 */
export function monthFlows(
  ledger: readonly LedgerRow[],
  view: BudgetView,
  month: string,
): MonthFlows {
  const income: number[] = [];
  const spending: number[] = [];
  const saved: number[] = [];

  for (const row of ledger) {
    if (!inView(row, view) || monthOf(row) !== month) continue;

    if (row.type === "income") income.push(countedInView(row, view).minor);
    if (row.type === "spending") spending.push(-countedInView(row, view).minor);
    if (row.type === "saved") saved.push(-countedInView(row, view).minor);
  }

  return {
    income: sumMinor([...income, leftOverInView(ledger, view, month)]),
    spending: sumMinor(spending),
    saved: sumMinor(saved),
  };
}

export const TREND_MONTHS = 12;

export type TrendPoint = { month: string } & MonthFlows;

export function trendPoints(
  ledger: readonly LedgerRow[],
  view: BudgetView,
  current: string,
): TrendPoint[] {
  return lastMonths(current, TREND_MONTHS).map((month) => ({
    month,
    ...monthFlows(ledger, view, month),
  }));
}

/** A share for display only, so it never feeds back into a money value. */
export function usedPercent(spent: number, budgeted: number): number {
  if (spent <= 0) return 0;
  return budgeted > 0 ? Math.round((spent / budgeted) * 100) : 100;
}
