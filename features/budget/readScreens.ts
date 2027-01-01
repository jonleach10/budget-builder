import type { SupabaseClient } from "@supabase/supabase-js";
import type { Countries } from "@/features/settings/countries";
import { shownAccounts } from "@/features/settings/shownCountries";
import type { PairingAccount } from "@/features/categorize/pairTransfers";
import { addDays } from "@/features/fx/dates";
import { FxError } from "@/features/fx/errors";
import type { RatesByDate } from "@/features/fx/findRate";
import type { Reporter } from "@/features/monitoring/reporter";
import type { ReimbursementLink } from "@/features/reimbursements/countedAmounts";
import { ReimbursementError } from "@/features/reimbursements/errors";
import {
  readReimbursementLinks,
  type DatedLink,
} from "@/features/reimbursements/readLinks";
import type { SavingsData } from "@/features/savings/balancesAt";
import { readSavings } from "@/features/savings/savingsStore";
import { SplitError } from "@/features/splits/errors";
import { PART_COLUMNS, PART_FIGURE_COLUMNS } from "@/features/splits/readParts";
import { TripError } from "@/features/trips/errors";
import type { DatabaseOperation } from "@/lib/databaseError";
import type { DataSource } from "@/lib/dataSource";
import { MoneyError } from "@/lib/money";
import { byName, inPositionOrder } from "@/lib/ordering";
import {
  readAllRows,
  ReadRowsError,
  type CountOption,
  type ReadOptions,
  type RowQuery,
} from "@/lib/readAllRows";
import { settle, unsettle, type Settled } from "@/lib/settled";
import { currencyFor, type Country } from "./budget";
import { buildBudgetScreen, type BudgetScreenData } from "./budgetScreenData";
import { BudgetError } from "./errors";
import { addMonths, lastDayOf } from "./months";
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
import { countryOf, viewsFor, type BudgetView } from "./screenParams";
import { TREND_MONTHS } from "./viewFigures";


/** The columns a `TransactionRow` holds, with a split row's parts. */
export const TRANSACTION_COLUMNS =
  "id, account_id, posted_on, amount_minor, currency, description, note, " +
  `base_amount_minor, base_currency, type, category_id, hidden, ${PART_COLUMNS}`;

/** A row as Overview reads it: its figures, and none of its text. */
type FigureRow = Omit<TransactionRow, "description" | "note" | "hidden">;

/** The columns a `FigureRow` holds. Overview shows no row's text, so it doesn't read it. */
const FIGURE_COLUMNS =
  "id, account_id, posted_on, amount_minor, currency, " +
  `base_amount_minor, base_currency, type, category_id, ${PART_FIGURE_COLUMNS}`;

const AMOUNT_COLUMNS = "month, country, category_id, amount_minor";

// findRate looks back up to 7 days, for a first of the month with no rate.
const RATE_LOOKBACK_DAYS = 7;

/** How long before the month shown a German savings balance can be from and still be converted. */
const SAVINGS_RATE_MONTHS = 12;

type ListReply = { data: unknown; error: unknown };

/** Reads a list that fits in one page. Throws `ReadRowsError`, naming the read, if it fails. */
export async function readList<Row>(
  query: PromiseLike<ListReply>,
  operation: DatabaseOperation,
): Promise<Row[]> {
  const { data, error } = await query;
  if (error || data === null) throw new ReadRowsError(operation);
  return data as Row[];
}

export function readAccounts(client: SupabaseClient): Promise<AccountRow[]> {
  return readList(client.from("accounts").select("id, name, country"), "read-accounts");
}

/** Each account's statement format, with no account digits. */
export function readPairingAccounts(
  client: SupabaseClient,
): Promise<PairingAccount[]> {
  return readList(client.from("accounts").select("id, format"), "read-accounts");
}

export async function readCategories(
  client: SupabaseClient,
): Promise<CategoryRow[]> {
  return inPositionOrder(
    await readList<CategoryRow>(
      client.from("categories").select("id, name, position"),
      "read-categories",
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
    { operation: "read-budget-amounts" },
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
      "read-nearest-budget-amounts",
    );
  };
  const [before, after] = await Promise.all([
    nearest("before"),
    nearest("after"),
  ]);
  return [...before, ...after];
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
  read: ReadOptions = {},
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
    { ...read, operation: "read-month-rows" },
  );
}

/** A quarter of the trend's rows mostly fits in one page, where 12 months often don't. */
const MONTHS_A_PART = 3;

/**
 * Each quarter's second page is asked for with its first, so a quarter of up
 * to 2,000 rows (years of statements at ten times the seed) takes one round
 * trip, not a count and then the rest. A quarter that fits a page costs one
 * empty request in the same round.
 */
const PART_READ: ReadOptions = { firstWave: 2 };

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
        PART_READ,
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

/**
 * The rates saved from one date to another, two years apart at most, so they fit
 * in one page. Rendering a screen never fetches one.
 */
async function readRates(
  client: SupabaseClient,
  from: string,
  to: string,
): Promise<RatesByDate> {
  const rows = await readList<{ rate_date: string; rate: string }>(
    client
      .from("fx_rates")
      .select("rate_date, rate")
      .eq("base", currencyFor("DE"))
      .eq("quote", currencyFor("US"))
      .gte("rate_date", from)
      .lte("rate_date", to),
    "read-rates",
  );
  return ratesByDate(rows);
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
    "read-any-row",
  );
  return rows.length > 0;
}

/**
 * Gives null if the screen can't be built, so it never claims there's nothing
 * to show, and reports why. These errors carry fixed messages and no row data.
 * Any other error is thrown again, and Next's own hook reports it.
 */
export async function orNull<Screen>(
  load: () => Promise<Screen>,
  report: Reporter,
): Promise<Screen | null> {
  try {
    return await load();
  } catch (error) {
    const known =
      error instanceof ReadRowsError ||
      error instanceof BudgetError ||
      error instanceof ReimbursementError ||
      error instanceof SplitError ||
      error instanceof TripError ||
      error instanceof MoneyError ||
      error instanceof FxError;
    if (!known) throw error;
    report(error);
    return null;
  }
}

/** The countries setting, or its read still running, so it can run with the rest. */
export type CountriesRead = Countries | null | PromiseLike<Countries | null>;

/**
 * Each view the owner's countries have, with its screen, or null where that view
 * can't be built. The views all come from one load, so switching between them
 * reads nothing.
 */
export type ViewScreens<Screen> = {
  views: readonly BudgetView[];
  screens: Partial<Record<BudgetView, Screen | null>>;
};

/**
 * Builds each view on its own, so a failure that belongs to one view, such as
 * Combined's missing rate read, leaves the others as they were.
 */
async function eachView<Screen>(
  views: readonly BudgetView[],
  build: ((view: BudgetView) => Screen) | null,
  report: Reporter,
): Promise<ViewScreens<Screen>["screens"]> {
  const built = await Promise.all(
    views.map((view) =>
      build === null ? null : orNull(async () => build(view), report),
    ),
  );
  return Object.fromEntries(views.map((view, index) => [view, built[index]]));
}

/**
 * Waits for the countries setting, started with the reads. Its failure throws
 * first, as it did when the page read it before the rest, and a read's failure
 * after it gives null.
 */
async function withCountries<Reads>(
  countriesRead: CountriesRead,
  load: () => Promise<Reads>,
  report: Reporter,
): Promise<{ countries: Countries | null; reads: Reads | null }> {
  const countries = settle(Promise.resolve(countriesRead));
  const reads = settle(orNull(load, report));
  return { countries: unsettle(await countries), reads: unsettle(await reads) };
}

/** Only Combined converts, so the country views take no rate. */
function ratesFor(view: BudgetView, rates: Settled<RatesByDate>): RatesByDate {
  return countryOf(view) === null ? unsettle(rates) : {};
}

type BudgetReads = {
  accounts: AccountRow[];
  categories: CategoryRow[];
  monthAmounts: BudgetAmountRow[];
  /** Each country's amounts either side of the month, for its view's setup. */
  neighbours: Record<Country, Settled<BudgetAmountRow[]>>;
  rates: Settled<RatesByDate>;
  rows: TransactionRow[];
  links: DatedLink[];
};

/**
 * Budget reads the month's amounts, plus, in a country's view, the amounts that
 * stand in for every other month. They're in month order, as a read of every
 * month would give them.
 */
function budgetAmounts(
  { monthAmounts, neighbours }: BudgetReads,
  month: string,
  view: BudgetView,
): BudgetAmountRow[] {
  const country = countryOf(view);
  if (country === null) return monthAmounts;
  const near = unsettle(neighbours[country]);
  return [
    ...near.filter((row) => row.month < month),
    ...monthAmounts,
    ...near.filter((row) => row.month > month),
  ];
}

/**
 * Every view's reads start at once, the countries setting's too, so the screen
 * waits one round trip and a view switch none. The views share the month's rows;
 * each country's nearest amounts and Combined's rate are read alongside, and with
 * US Only, Germany's and the rate are read and not used.
 */
export async function readBudgetViews(
  { connect, report }: DataSource,
  month: string,
  countriesRead: CountriesRead = null,
): Promise<ViewScreens<BudgetScreenData>> {
  const { countries, reads } = await withCountries(
    countriesRead,
    async (): Promise<BudgetReads> => {
      const client = await connect();
      const first = `${month}-01`;
      const [accounts, categories, monthAmounts, us, de, rates, rows, links] =
        await Promise.all([
          readAccounts(client),
          readCategories(client),
          readMonthAmounts(client, month),
          settle(readNeighbourAmounts(client, month, "US")),
          settle(readNeighbourAmounts(client, month, "DE")),
          settle(readRates(client, addDays(first, -RATE_LOOKBACK_DAYS), first)),
          readShownRows<TransactionRow>(
            client,
            TRANSACTION_COLUMNS,
            month,
            addMonths(month, 1),
          ),
          readReimbursementLinks(client),
        ]);
      return {
        accounts,
        categories,
        monthAmounts,
        neighbours: { US: us, DE: de },
        rates,
        links,
        rows,
      };
    },
    report,
  );
  const views = viewsFor(countries);
  const ledger =
    reads === null
      ? null
      : await orNull(
          async () =>
            toLedger(reads.rows, reads.accounts, reads.categories, reads.links),
          report,
        );

  return {
    views,
    screens: await eachView(
      views,
      reads === null || ledger === null
        ? null
        : (view) =>
            buildBudgetScreen(
              { month, view },
              {
                categories: reads.categories,
                amounts: budgetAmounts(reads, month, view),
                rates: ratesFor(view, reads.rates),
                ledger,
                links: reads.links,
              },
            ),
      report,
    ),
  };
}

/** An account as Overview reads it, which also says whose savings it adds up. */
type OverviewAccount = AccountRow & { currency: string; is_savings: boolean };

/** By name, as Accounts lists them, so a sentence that names several keeps its order. */
async function readOverviewAccounts(client: SupabaseClient): Promise<OverviewAccount[]> {
  const accounts = await readList<OverviewAccount>(
    client.from("accounts").select("id, name, country, currency, is_savings"),
    "read-accounts",
  );
  return accounts.sort(byName);
}

type OverviewReads = {
  client: SupabaseClient;
  accounts: OverviewAccount[];
  categories: CategoryRow[];
  amounts: BudgetAmountRow[];
  rates: Settled<RatesByDate>;
  trendRows: FigureRow[];
  monthRows: FigureRow[];
  /** Null when the trend's rows have the month before the one shown. */
  lastMonthRows: Settled<FigureRow[] | null>;
  links: ReimbursementLink[];
  savings: Pick<SavingsData, "rows" | "entries">;
};

/**
 * The saved rates Overview converts at. They go back a year before the month shown,
 * because a savings balance can be that old, and its date isn't known until the
 * same round trip is back. They go on to the current month, for the balances at
 * the trend's month-ends. A month before the trend has a request of its own beside
 * the trend's, so neither can pass a page, however far back the month is.
 */
async function readOverviewRates(
  client: SupabaseClient,
  month: string,
  current: string,
): Promise<RatesByDate> {
  const readAround = (first: string, last: string) =>
    readRates(client, `${addMonths(first, -SAVINGS_RATE_MONTHS)}-01`, lastDayOf(last));

  if (month >= addMonths(current, 1 - TREND_MONTHS)) {
    return readAround(month < current ? month : current, month < current ? current : month);
  }
  const [forMonth, forTrend] = await Promise.all([
    readAround(month, month),
    readAround(current, current),
  ]);
  return { ...forMonth, ...forTrend };
}

/**
 * The trend's rows hold the month's, and the month before's, when those are in the
 * trend, so neither is read twice. Every read starts at once. Only Combined compares
 * with the month before, so a failure of that read is held until it's needed.
 */
async function readOverview(
  connect: DataSource["connect"],
  month: string,
  current: string,
): Promise<OverviewReads> {
  const client = await connect();
  const trendFirst = addMonths(current, 1 - TREND_MONTHS);
  const trendEnd = addMonths(current, 1);
  const readOutsideTrend = async (wanted: string): Promise<FigureRow[] | null> =>
    wanted >= trendFirst && wanted < trendEnd
      ? null
      : readShownRows<FigureRow>(client, FIGURE_COLUMNS, wanted, addMonths(wanted, 1));

  const [accounts, categories, amounts, rates, trendRows, links, outsideRows, lastMonthRows, savings] =
    await Promise.all([
      readOverviewAccounts(client),
      readCategories(client),
      readMonthAmounts(client, month),
      settle(readOverviewRates(client, month, current)),
      readShownRowsInParts<FigureRow>(
        client,
        FIGURE_COLUMNS,
        trendFirst,
        trendEnd,
      ),
      readReimbursementLinks(client),
      readOutsideTrend(month),
      settle(readOutsideTrend(addMonths(month, -1))),
      readSavings(client),
    ]);
  return {
    client,
    accounts,
    categories,
    amounts,
    rates,
    links,
    savings,
    trendRows,
    monthRows:
      outsideRows ??
      trendRows.filter((row) => row.posted_on.slice(0, 7) === month),
    lastMonthRows,
  };
}

/**
 * Leaving out the countries shows both, as before the setting. Every view's
 * reads start at once, the countries setting's too, so the screen waits one round
 * trip and a view switch none. Only when no trend row is on a shown account does
 * it ask whether there's any row at all, which costs a second round trip.
 */
export async function readOverviewViews(
  { connect, report }: DataSource,
  month: string,
  current: string,
  countriesRead: CountriesRead = null,
): Promise<ViewScreens<OverviewScreenData>> {
  const { countries, reads } = await withCountries(
    countriesRead,
    () => readOverview(connect, month, current),
    report,
  );
  const views = viewsFor(countries);
  const shared =
    reads === null
      ? null
      : await orNull(async () => {
          const { client, accounts, categories, trendRows, monthRows, links } = reads;
          const shownIds = new Set(
            shownAccounts(accounts, countries).map(({ id }) => id),
          );
          const hasTransactions =
            [...trendRows, ...monthRows].some((row) =>
              shownIds.has(row.account_id),
            ) || (await hasAnyTransaction(client, accounts, countries));
          const ledgerOf = (rows: readonly FigureRow[]) =>
            toLedger(rows.map(withoutText), accounts, categories, links);
          const trendLedger = ledgerOf(trendRows);
          const lastMonthLedger = async () => {
            const rows = unsettle(reads.lastMonthRows);
            return rows === null ? trendLedger : ledgerOf(rows);
          };
          return {
            hasTransactions,
            ledger: ledgerOf(monthRows),
            trendLedger,
            // Its failure costs Combined one card, and the other views nothing.
            lastMonthLedger: views.includes("combined")
              ? await orNull(lastMonthLedger, report)
              : null,
            savings: {
              accounts: accounts.filter(({ is_savings }) => is_savings),
              ...reads.savings,
            },
          };
        }, report);

  return {
    views,
    screens: await eachView(
      views,
      reads === null || shared === null
        ? null
        : (view) =>
            buildOverviewScreen({ month, view }, current, {
              categories: reads.categories,
              amounts: reads.amounts,
              rates: ratesFor(view, reads.rates),
              ...shared,
            }),
      report,
    ),
  };
}
