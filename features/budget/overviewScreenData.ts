import { netChangeByMonth } from "@/features/savings/netChange";
import { newestRowsText } from "@/features/savings/newestRows";
import {
  buildSavingsTrend,
  type NamedSavingsData,
  type SavingsTrend,
} from "@/features/savings/savingsChart";
import { buildSavingsTile, type SavingsTile } from "@/features/savings/savingsTile";
import { formatMoney, sumMinor } from "@/lib/money";
import type { CategoryComparison } from "./compareBudget";
import { layoutLineChart, type ChartLayout } from "./lineChartLayout";
import { monthName, shortMonthName } from "./months";
import type { LedgerRow } from "./rows";
import type { BudgetView, ScreenParams } from "./screenParams";
import {
  currencyNote,
  firstOfMonth,
  noRateMessage,
  reviewHref,
  reviewText,
} from "./screenText";
import { buildSinceLastMonth, type SinceLastMonth } from "./sinceLastMonth";
import {
  compareView,
  inView,
  leftOverInView,
  monthFlows,
  trendPoints,
  usedPercent,
  viewCurrency,
  type TrendPoint,
  type ViewData,
} from "./viewFigures";

export type OverviewData = ViewData & {
  /** The rows of the 12 months the trend covers, whichever month is selected. */
  trendLedger: readonly LedgerRow[];
  /**
   * Holds the rows of the month before the selected one, and can hold others. Null
   * when they couldn't be read. Only Combined uses them.
   */
  lastMonthLedger: readonly LedgerRow[] | null;
  hasTransactions: boolean;
  /** Both countries' savings accounts, with every row on them and every balance entered. */
  savings: NamedSavingsData;
};

export type ReadyOverview = {
  status: "ready";
  subtitle: string;
  review: string;
  reviewHref: string | null;
  budgeted: string;
  spent: string;
  remaining: string;
  over: boolean;
  /** Under or over budget. Null when exactly the budget is spent. */
  budgetStatus: string | null;
  used: { percent: number; label: string };
  income: string;
  /** Only in a month whose income holds money left over from reimbursements. */
  incomeHint: string | null;
  netSaved: string;
  moneySaved: string;
  /** How far the savings accounts' rows go, while one of them has none from the month's end on. */
  moneySavedNote: string | null;
  savings: SavingsTile;
  /** Null in the US and Germany views, which convert nothing. */
  sinceLastMonth: SinceLastMonth | null;
  trend: ChartLayout;
  /** Null when the view has no savings account, and no Saved row in the trend's months. */
  savingsTrend: SavingsTrend | null;
};

export type OverviewScreenData =
  | ReadyOverview
  | { status: "no-rate"; subtitle: string; message: string }
  | { status: "empty"; subtitle: string; title: string; text: string };

function budgetStatus(remaining: number): string | null {
  if (remaining === 0) return null;
  return remaining < 0 ? "Over budget" : "Under budget";
}

function leftOverHint(minor: number, money: (minor: number) => string): string | null {
  return minor > 0 ? `Includes ${money(minor)} left over from reimbursements` : null;
}

function incomeAndSpending(points: readonly TrendPoint[], currency: string): ChartLayout {
  return layoutLineChart({
    columns: points.map(({ month }) => ({
      name: monthName(month),
      short: shortMonthName(month),
    })),
    series: [
      {
        key: "income",
        label: "Income",
        color: "chart-1",
        values: points.map(({ income }) => income),
      },
      {
        key: "spending",
        label: "Spending",
        color: "chart-2",
        values: points.map(({ spending }) => spending),
      },
    ],
    currency,
  });
}

/** What the Saved rows came to in each month, or null when the view has none, which isn't the same as $0. */
function savedByMonth(
  points: readonly TrendPoint[],
  ledger: readonly LedgerRow[],
  view: BudgetView,
): number[] | null {
  const hasAny = ledger.some((row) => row.type === "saved" && inView(row, view));
  return hasAny ? points.map(({ saved }) => saved) : null;
}

/**
 * Combined's no-rate message comes first, because Combined can't have a rate
 * until the first import. The trend always ends at the current month, wherever
 * the month picker is.
 */
export function buildOverviewScreen(
  { month, view }: ScreenParams,
  current: string,
  data: OverviewData,
): OverviewScreenData {
  const currency = viewCurrency(view);
  const scope = currencyNote(currency);

  const compared = compareView(view, month, data);
  if (compared.status === "no-rate") {
    return {
      status: "no-rate",
      subtitle: scope,
      message: noRateMessage(month),
    };
  }
  if (!data.hasTransactions) {
    return {
      status: "empty",
      subtitle: scope,
      title: "No Statements Imported Yet",
      text: "Spending, income and the 12-month trend appear after the first import.",
    };
  }

  const { categories, needsReview } = compared.comparison;
  const total = (pick: (row: CategoryComparison) => number) =>
    sumMinor(categories.map(pick));
  const budgeted = total((row) => row.budgeted);
  const spent = total((row) => row.spent);
  const remaining = total((row) => row.remaining);

  const flows = monthFlows(data.ledger, view, month);
  const percent = usedPercent(spent, budgeted);
  const money = (minor: number) => formatMoney({ minor, currency });

  const points = trendPoints(data.trendLedger, view, current);

  return {
    status: "ready",
    subtitle:
      view === "combined"
        ? `${scope} Budgets use the ${firstOfMonth(month)} rate, and spending uses each row's saved rate.`
        : scope,
    review: reviewText(needsReview),
    reviewHref: reviewHref(needsReview),
    budgeted: money(budgeted),
    spent: money(spent),
    remaining: money(remaining),
    over: remaining < 0,
    budgetStatus: budgetStatus(remaining),
    used: {
      percent: Math.min(percent, 100),
      label: `${percent}% of the budget used`,
    },
    income: money(flows.income),
    incomeHint: leftOverHint(leftOverInView(data.ledger, view, month), money),
    netSaved: money(sumMinor([flows.income, -flows.spending])),
    // What the month adds to both lines of the savings chart, while it shows change.
    moneySaved: money(
      sumMinor([flows.saved, netChangeByMonth(data.savings, view)(month)]),
    ),
    moneySavedNote: newestRowsText({ month, view }, current, data.savings),
    savings: buildSavingsTile({ month, view }, current, data.savings, data.rates),
    sinceLastMonth:
      view === "combined"
        ? buildSinceLastMonth({ month, current }, data.ledger, data.lastMonthLedger)
        : null,
    trend: incomeAndSpending(points, currency),
    savingsTrend: buildSavingsTrend(
      { view, months: points.map((point) => point.month), currency },
      savedByMonth(points, data.trendLedger, view),
      data.savings,
      data.rates,
    ),
  };
}
