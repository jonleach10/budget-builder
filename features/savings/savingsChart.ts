import { currencyFor, type Country } from "@/features/budget/budget";
import {
  layoutLineChart,
  type ChartInput,
  type ChartLayout,
  type ChartValue,
} from "@/features/budget/lineChartLayout";
import {
  firstDayName,
  lastDayOf,
  monthName,
  shortDateAsOf,
  shortMonthName,
} from "@/features/budget/months";
import type { BudgetView } from "@/features/budget/screenParams";
import { convertMoney } from "@/features/fx/convertMoney";
import { newestRate, type RatesByDate } from "@/features/fx/findRate";
import { sumMinor } from "@/lib/money";
import { balancesAt, type AccountBalance, type SavingsData } from "./balancesAt";
import { accountsInView, netChangeByMonth } from "./netChange";

/** The savings accounts by name, because the note says which one has no balance. */
export type NamedSavingsData = Omit<SavingsData, "accounts"> & {
  accounts: readonly (SavingsData["accounts"][number] & { name: string })[];
};

/** The Savings and Brokerage chart, and the sentences that say what its lines show. */
export type SavingsTrend = { note: string; layout: ChartLayout };

type Series = ChartInput["series"][number];

type SavingsLine = {
  /** The month its change is counted from. Null when it shows balances, or no figure at all. */
  changeFrom: string | null;
  sentence: string;
  series: Series;
};

/** What the accounts held together at a month's end, or what's missing to say so. */
type MonthEnd = number | "no-balance" | "no-rate";

/** As the Savings Balance tile says it. With no dot, because the line hasn't started. */
const BEFORE_THE_LINE: Record<Exclude<MonthEnd, number>, ChartValue> = {
  "no-balance": { missing: "No balance yet", plotted: false },
  "no-rate": { missing: "No EUR rate", plotted: false },
};

/** Before the first row there's nothing to count, which isn't the same as no change. */
const BEFORE_THE_ROWS: ChartValue = { missing: "No rows yet", plotted: false };

const LINE = { key: "savings", label: "Savings", color: "chart-3" } as const;

// Joins names as "A, B and C".
const NAMES = new Intl.ListFormat("en-GB");

function isFigure(end: MonthEnd): end is number {
  return typeof end === "number";
}

/** In the view's currency. Combined converts Germany's at the newest saved rate by the month's end. */
function monthEnd(
  view: BudgetView,
  balances: readonly AccountBalance[],
  rates: RatesByDate,
  date: string,
): MonthEnd {
  const minors: Record<Country, number[]> = { US: [], DE: [] };
  for (const { account, balance } of balances) {
    if (balance === null) return "no-balance";
    minors[account.country].push(balance.amount.minor);
  }
  if (view !== "combined" || minors.DE.length === 0) {
    return sumMinor([...minors.US, ...minors.DE]);
  }

  const rate = newestRate(rates, date);
  if (rate === undefined) return "no-rate";
  const germany = { minor: sumMinor(minors.DE), currency: currencyFor("DE") };
  return sumMinor([...minors.US, convertMoney(germany, rate, currencyFor("US")).minor]);
}

/** Who has no balance: the accounts by name in a country's view, and the countries in Combined. */
function missingNames(
  view: BudgetView,
  accounts: NamedSavingsData["accounts"],
  balances: readonly AccountBalance[],
): string[] {
  const missing = accounts.filter((_, index) => balances[index].balance === null);
  if (view !== "combined") return missing.map(({ name }) => name);
  const isMissing = (country: Country) => missing.some((account) => account.country === country);
  return [...(isMissing("US") ? ["the US"] : []), ...(isMissing("DE") ? ["Germany"] : [])];
}

function balanceSentence(months: readonly string[], ends: readonly MonthEnd[], start: number) {
  if (start === 0) return "Savings shows month-end balances.";
  const first =
    ends[start - 1] === "no-rate"
      ? "the first month with a saved EUR rate"
      : "the first month with one for every savings account";
  return `Savings shows month-end balances from ${monthName(months[start])}, ${first}.`;
}

/**
 * Says up to which day every account's balance is known, once that's before the
 * current month, so an old figure never reads as a new month's. The others can
 * still move the line after it.
 */
function completeUpTo(newest: readonly AccountBalance[], current: string): string {
  const oldest = newest.flatMap(({ balance }) => (balance === null ? [] : [balance.on])).sort()[0];
  if (oldest.slice(0, 7) >= current) return "";
  return ` They're complete up to ${shortDateAsOf(oldest, current)}. After that, an account with no newer balance counts at its last one.`;
}

function runningTotal(values: readonly number[]): number[] {
  return values.map((_, index) => sumMinor(values.slice(0, index + 1)));
}

/**
 * The change since the window's start, or since the accounts' first row when that's
 * later. `why` is what keeps the line from showing balances.
 */
function changeLine(
  view: BudgetView,
  months: readonly string[],
  data: SavingsData,
  why: string,
): SavingsLine {
  const ids = new Set(data.accounts.map(({ id }) => id));
  const rowMonths = data.rows.flatMap(({ accountId, postedOn }) =>
    ids.has(accountId) ? [postedOn.slice(0, 7)] : [],
  );
  const start = months.findIndex((month) => rowMonths.some((rowMonth) => rowMonth <= month));
  if (start === -1) {
    return {
      changeFrom: null,
      sentence: `Savings has no figures, because ${why} and there are no rows to count.`,
      series: { ...LINE, values: months.map(() => BEFORE_THE_ROWS) },
    };
  }

  const totals = runningTotal(months.map(netChangeByMonth(data, view)));
  return {
    changeFrom: months[start],
    sentence: `Savings shows the change since ${firstDayName(months[start])}, because ${why}.`,
    series: {
      ...LINE,
      values: totals.map((total, index) => (index < start ? BEFORE_THE_ROWS : total)),
      signed: true,
    },
  };
}

/**
 * Month-end balances, from the first month that has one for every savings account
 * in the view. Once an account has a balance, it has one at every later month's
 * end, so the line never breaks. When even the last month lacks one, or a rate to
 * convert it, the line is the change over the months, which needs neither.
 */
function savingsLine(
  view: BudgetView,
  months: readonly string[],
  { accounts, ...stored }: NamedSavingsData,
  rates: RatesByDate,
): SavingsLine | null {
  const shown = accountsInView(accounts, view);
  if (shown.length === 0) return null;

  const at = balancesAt({ accounts: shown, ...stored });
  const ends = months.map((month) => monthEnd(view, at(lastDayOf(month)), rates, lastDayOf(month)));
  const start = ends.findIndex(isFigure);
  const last = months.length - 1;
  const newest = at(lastDayOf(months[last]));
  if (start !== -1) {
    return {
      changeFrom: null,
      sentence: balanceSentence(months, ends, start) + completeUpTo(newest, months[last]),
      series: { ...LINE, values: ends.map((end) => (isFigure(end) ? end : BEFORE_THE_LINE[end])) },
    };
  }

  const names = missingNames(view, shown, newest);
  const why =
    ends[last] === "no-rate"
      ? "no EUR rate was found"
      : `${NAMES.format(names)} ${names.length === 1 ? "has" : "have"} no balance yet`;
  return changeLine(view, months, { accounts: shown, ...stored }, why);
}

/** A start both lines share is only said once, by the sentence for Savings. */
function brokerageSentence(savings: SavingsLine | null, firstMonth: string): string {
  const since = savings?.changeFrom === firstMonth ? "" : ` since ${firstDayName(firstMonth)}`;
  return `Brokerage shows money moved in${since}, not market value.`;
}

/**
 * The trend's second chart, for the same months as the first. `savedByMonth` is what
 * the Saved rows came to in each month, or null when the view has none in them.
 * Null when there's neither a savings account nor a Saved row to draw.
 */
export function buildSavingsTrend(
  { view, months, currency }: { view: BudgetView; months: readonly string[]; currency: string },
  savedByMonth: readonly number[] | null,
  data: NamedSavingsData,
  rates: RatesByDate,
): SavingsTrend | null {
  const savings = savingsLine(view, months, data, rates);
  if (savings === null && savedByMonth === null) return null;

  const brokerage: Series[] =
    savedByMonth === null
      ? []
      : [
          {
            key: "brokerage",
            label: "Brokerage",
            color: "chart-5",
            values: runningTotal(savedByMonth),
            dashed: true,
            signed: true,
          },
        ];
  return {
    note: [
      ...(savings === null ? [] : [savings.sentence]),
      ...(savedByMonth === null ? [] : [brokerageSentence(savings, months[0])]),
    ].join(" "),
    layout: layoutLineChart({
      columns: months.map((month) => ({ name: monthName(month), short: shortMonthName(month) })),
      series: [...(savings === null ? [] : [savings.series]), ...brokerage],
      currency,
    }),
  };
}
