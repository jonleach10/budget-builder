import type { SupabaseClient } from "@supabase/supabase-js";
import { serverClient } from "@/features/auth/requireSession";
import type { Countries } from "@/features/settings/countries";
import { shownAccounts } from "@/features/settings/shownCountries";
import type { PairingAccount } from "@/features/categorize/pairTransfers";
import { addDays } from "@/features/fx/dates";
import { FxError } from "@/features/fx/errors";
import type { RatesByDate } from "@/features/fx/findRate";
import { MoneyError } from "@/lib/money";
import { inPositionOrder } from "@/lib/ordering";
import {
  readAllRows,
  ReadRowsError,
  type CountOption,
  type RowQuery,
} from "@/lib/readAllRows";
import { currencyFor, type Country } from "./budget";
import { buildBudgetScreen, type BudgetScreenData } from "./budgetScreenData";
import { BudgetError } from "./errors";
import { addMonths } from "./months";
import {
  buildOverviewScreen,
  type OverviewScreenData,
} from "./overviewScreenData";
import {
  toLedger,
  type AccountRow,
  type BudgetAmountRow,
  type CategoryRow,
  type TransactionRow,
} from "./rows";
import { countryOf, type ScreenParams } from "./screenParams";
import { TREND_MONTHS } from "./viewFigures";

/** The columns a `TransactionRow` holds. */
export const TRANSACTION_COLUMNS =
  "id, account_id, posted_on, amount_minor, currency, description, note, " +
  "base_amount_minor, base_currency, type, category_id, hidden";

/** A row as Overview reads it: its figures, and none of its text. */
type FigureRow = Omit<TransactionRow, "description" | "note" | "hidden">;

/** The columns a `FigureRow` holds. Overview shows no row's text, so it doesn't read it. */
const FIGURE_COLUMNS =
  "id, account_id, posted_on, amount_minor, currency, " +
  "base_amount_minor, base_currency, type, category_id";

const AMOUNT_COLUMNS = "month, country, category_id, amount_minor";

// findRate looks back up to 7 days, for a first of the month with no rate.
const RATE_LOOKBACK_DAYS = 7;

type ListReply = { data: unknown; error: unknown };

/** Reads a list that fits in one page. Throws `ReadRowsError` if it fails. */
export async function readList<Row>(
  query: PromiseLike<ListReply>,
): Promise<Row[]> {
  const { data, error } = await query;
  if (error || data === null) throw new ReadRowsError();
  return data as Row[];
}

export function readAccounts(client: SupabaseClient): Promise<AccountRow[]> {
  return readList(client.from("accounts").select("id, name, country"));
}

/** Each account's statement format, with no account digits. */
export function readPairingAccounts(
  client: SupabaseClient,
): Promise<PairingAccount[]> {
  return readList(client.from("accounts").select("id, format"));
}

export async function readCategories(
  client: SupabaseClient,
): Promise<CategoryRow[]> {
  return inPositionOrder(
    await readList<CategoryRow>(
      client.from("categories").select("id, name, position"),
    ),
  );
}

/** The amounts saved for one month, both countries'. */
function readMonthAmounts(
  client: SupabaseClient,
  month: string,
): Promise<BudgetAmountRow[]> {
  return readAllRows(
    (options: CountOption) =>
      client
        .from("budget_amounts")
        .select(AMOUNT_COLUMNS, options)
        .eq("month", month) as unknown as RowQuery<BudgetAmountRow>,
    ["month", "country", "category_id"],
  );
}

/**
 * One saved amount from the country's latest month before this one, and one
 * from its earliest month after. A month with none offers the nearest with some,
 * and the nearest is always one of these two, so these stand in for every month.
 */
async function readNeighbourAmounts(
  client: SupabaseClient,
  month: string,
  country: Country,
): Promise<BudgetAmountRow[]> {
  const nearest = (side: "before" | "after") => {
    const query = client
      .from("budget_amounts")
      .select(AMOUNT_COLUMNS)
      .eq("country", country);
    return readList<BudgetAmountRow>(
      (side === "before"
        ? query.lt("month", month).order("month", { ascending: false })
        : query.gte("month", addMonths(month, 1)).order("month")
      ).limit(1),
    );
  };
  const [before, after] = await Promise.all([
    nearest("before"),
    nearest("after"),
  ]);
  return [...before, ...after];
}

/**
 * Budget reads the month's amounts, plus, in a country's view, the amounts that
 * stand in for every other month. They're in month order, as a read of every
 * month would give them.
 */
async function readBudgetAmounts(
  client: SupabaseClient,
  month: string,
  country: Country | null,
): Promise<BudgetAmountRow[]> {
  const [amounts, neighbours] = await Promise.all([
    readMonthAmounts(client, month),
    country === null
      ? Promise.resolve([])
      : readNeighbourAmounts(client, month, country),
  ]);
  return [
    ...neighbours.filter((row) => row.month < month),
    ...amounts,
    ...neighbours.filter((row) => row.month > month),
  ];
}

/**
 * Reads the rows posted from the start of one month up to the start of another.
 * Hidden rows are left out here, as toLedger would leave them out.
 */
function readShownRows<Row>(
  client: SupabaseClient,
  columns: string,
  firstMonth: string,
  endMonth: string,
): Promise<Row[]> {
  return readAllRows(
    (options: CountOption) =>
      client
        .from("transactions")
        .select(columns, options)
        .eq("hidden", false)
        .gte("posted_on", `${firstMonth}-01`)
        .lt("posted_on", `${endMonth}-01`) as unknown as RowQuery<Row>,
    ["id"],
  );
}

/** A quarter of the trend's rows mostly fits in one page, where 12 months often don't. */
const MONTHS_A_PART = 3;

/**
 * Reads the months in parts of a few months each, all at once, so a long span
 * costs one round trip rather than a page after another. The rows come back in
 * ID order, as one read would give them.
 */
async function readShownRowsInParts<Row extends { id: string }>(
  client: SupabaseClient,
  columns: string,
  firstMonth: string,
  endMonth: string,
): Promise<Row[]> {
  const starts: string[] = [];
  for (let start = firstMonth; start < endMonth; start = addMonths(start, MONTHS_A_PART)) {
    starts.push(start);
  }
  const parts = await Promise.all(
    starts.map((start) => {
      const end = addMonths(start, MONTHS_A_PART);
      return readShownRows<Row>(
        client,
        columns,
        start,
        end < endMonth ? end : endMonth,
      );
    }),
  );
  return parts.flat().sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** Overview's figures never read a row's text, so it's left empty. */
function withoutText(row: FigureRow): TransactionRow {
  return { ...row, description: "", note: null, hidden: false };
}

export function ratesByDate(
  rows: readonly { rate_date: string; rate: string }[],
): RatesByDate {
  return Object.fromEntries(rows.map((row) => [row.rate_date, row.rate]));
}

/** Only ever reads saved rates, so rendering a screen fetches nothing. */
async function readRates(
  client: SupabaseClient,
  month: string,
): Promise<RatesByDate> {
  const first = `${month}-01`;
  const rows = await readList<{ rate_date: string; rate: string }>(
    client
      .from("fx_rates")
      .select("rate_date, rate")
      .eq("base", currencyFor("DE"))
      .eq("quote", currencyFor("US"))
      .gte("rate_date", addDays(first, -RATE_LOOKBACK_DAYS))
      .lte("rate_date", first),
  );
  return ratesByDate(rows);
}

/** Only Combined converts, so the other views don't read a rate. */
function readViewRates(
  client: SupabaseClient,
  { month, view }: ScreenParams,
): Promise<RatesByDate> {
  return countryOf(view) === null
    ? readRates(client, month)
    : Promise.resolve({});
}

/** Counts only rows on the shown accounts, so US Only isn't kept from empty by Germany. */
async function hasAnyTransaction(
  client: SupabaseClient,
  accounts: readonly AccountRow[],
  countries: Countries | null,
): Promise<boolean> {
  const shown = shownAccounts(accounts, countries);
  if (shown.length === 0) return false;

  const query = client.from("transactions").select("id");
  const rows = await readList(
    (shown.length === accounts.length
      ? query
      : query.in(
          "account_id",
          shown.map(({ id }) => id),
        )
    ).limit(1),
  );
  return rows.length > 0;
}

/**
 * Gives null if the screen can't be built, so it never claims there's nothing
 * to show. These errors carry fixed messages and no row data.
 */
export async function orNull<Screen>(
  load: () => Promise<Screen>,
): Promise<Screen | null> {
  try {
    return await load();
  } catch (error) {
    const known =
      error instanceof ReadRowsError ||
      error instanceof BudgetError ||
      error instanceof MoneyError ||
      error instanceof FxError;
    if (!known) throw error;
    return null;
  }
}

/** Every read starts at once, so the screen waits one round trip. */
export async function loadBudgetScreen(
  params: ScreenParams,
): Promise<BudgetScreenData | null> {
  return orNull(async () => {
    const client = await serverClient();
    const { month, view } = params;
    const [accounts, categories, amounts, rates, rows] = await Promise.all([
      readAccounts(client),
      readCategories(client),
      readBudgetAmounts(client, month, countryOf(view)),
      readViewRates(client, params),
      readShownRows<TransactionRow>(
        client,
        TRANSACTION_COLUMNS,
        month,
        addMonths(month, 1),
      ),
    ]);
    return buildBudgetScreen(params, {
      categories,
      amounts,
      rates,
      ledger: toLedger(rows, accounts, categories),
    });
  });
}

/**
 * Leaving out the countries shows both, as before the setting. The trend's rows
 * hold the month's when the month is in the trend, so it isn't read twice. Every
 * read starts at once. Only when no trend row is on a shown account does it ask
 * whether there's any row at all, which costs a second round trip.
 */
export async function loadOverviewScreen(
  params: ScreenParams,
  current: string,
  countries: Countries | null = null,
): Promise<OverviewScreenData | null> {
  return orNull(async () => {
    const client = await serverClient();
    const { month } = params;
    const trendFirst = addMonths(current, 1 - TREND_MONTHS);
    const trendEnd = addMonths(current, 1);
    const inTrend = month >= trendFirst && month < trendEnd;

    const [accounts, categories, amounts, rates, trendRows, outsideRows] =
      await Promise.all([
        readAccounts(client),
        readCategories(client),
        readMonthAmounts(client, month),
        readViewRates(client, params),
        readShownRowsInParts<FigureRow>(
          client,
          FIGURE_COLUMNS,
          trendFirst,
          trendEnd,
        ),
        inTrend
          ? Promise.resolve(null)
          : readShownRows<FigureRow>(
              client,
              FIGURE_COLUMNS,
              month,
              addMonths(month, 1),
            ),
      ]);
    const monthRows =
      outsideRows ??
      trendRows.filter((row) => row.posted_on.slice(0, 7) === month);

    const shownIds = new Set(
      shownAccounts(accounts, countries).map(({ id }) => id),
    );
    const hasTransactions =
      [...trendRows, ...monthRows].some((row) => shownIds.has(row.account_id)) ||
      (await hasAnyTransaction(client, accounts, countries));

    const ledgerOf = (rows: readonly FigureRow[]) =>
      toLedger(rows.map(withoutText), accounts, categories);

    return buildOverviewScreen(params, current, {
      categories,
      amounts,
      rates,
      ledger: ledgerOf(monthRows),
      trendLedger: ledgerOf(trendRows),
      hasTransactions,
    });
  });
}
