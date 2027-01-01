import type { AccountRecord } from "@/features/accounts/accountScreenData";
import { currencyFor } from "@/features/budget/budget";
import { BudgetError } from "@/features/budget/errors";
import { shortDateAsOf } from "@/features/budget/months";
import type { CategoryRow } from "@/features/budget/rows";
import { countryOf, type BudgetView } from "@/features/budget/screenParams";
import { TYPE_LABELS } from "@/features/rules/rules";
import type { RowTitle } from "@/features/transactions/rowTitle";
import { transactionsHref } from "@/features/transactions/transactionsParams";
import { formatMoney, sumMinor, type Money } from "@/lib/money";
import { detectRecurring, type RecurringRow, type RecurringSeries } from "./detectRecurring";
import {
  AMOUNT_VARIES,
  chargesText,
  EURO_CHARGES,
  NOT_IMPORTED,
  NOT_IN_TOTAL,
  priceText,
  totalNotes,
  yearlyText,
} from "./recurringTexts";

type Flag = { kind: "missed" | "price-up" | "price-down" | "stopped"; text: string };

export type RecurringLine = RowTitle & {
  id: string;
  /** Transactions on its account, in the month of its last charge. */
  href: string;
  cadence: string;
  account: string;
  /** Null when its last charge needs review. */
  category: string | null;
  last: { amount: string; date: string };
  /** Null once it has stopped. */
  next: { text: string; note: string | null } | null;
  /** Null once it has stopped. In Combined, a euro charge's own amount is under the USD. */
  yearly: { amount: string; original: string | null; notes: string[] } | null;
  /** The last charge, the next one and the notes in one line, for a phone. */
  details: string;
  flags: Flag[];
};

export type RecurringGroup = {
  title: string;
  note: string | null;
  lines: RecurringLine[];
};

export type RecurringSummary = {
  charges: string;
  /** Has "about" before it when a counted amount varies. */
  isEstimate: boolean;
  total: string;
  notes: string[];
  stats: { label: string; value: string }[];
};

type RecurringScreenData =
  | { status: "empty" }
  | { status: "ready"; summary: RecurringSummary; groups: RecurringGroup[] };

/** One view of the page. */
export type RecurringViewData = { view: BudgetView; screen: RecurringScreenData };

type RecurringSource = {
  /** Every row since `READ_DAYS` ago on these accounts, hidden ones too. */
  rows: readonly RecurringRow[];
  accounts: readonly AccountRecord[];
  categories: readonly Pick<CategoryRow, "id" | "name">[];
  /** Today, as YYYY-MM-DD, passed in so nothing here reads the clock. */
  today: string;
};

/** A series as one view shows it, with its yearly cost in the view's currency. */
type Shown = { series: RecurringSeries; account: AccountRecord; yearly: Money };

type Context = Pick<RecurringSource, "categories" | "today">;

const NEEDS_A_LOOK = "Needs a Look";

function viewCurrency(view: BudgetView): string {
  return currencyFor(countryOf(view) ?? "US");
}

/** Largest yearly cost first. The key settles two of one name and cost. */
function largestFirst(a: Shown, b: Shown): number {
  return (
    b.yearly.minor - a.yearly.minor ||
    a.series.latest.title.localeCompare(b.series.latest.title) ||
    a.series.key.localeCompare(b.series.key)
  );
}

/** A country's view has its own accounts, in their currency. Combined has all of them, in USD. */
function shownIn(
  view: BudgetView,
  found: readonly RecurringSeries[],
  accounts: readonly AccountRecord[],
): Shown[] {
  const country = countryOf(view);
  const accountsById = new Map(accounts.map((account) => [account.id, account]));
  return found
    .flatMap((series): Shown[] => {
      const account = accountsById.get(series.accountId);
      if (account === undefined) throw new BudgetError("unknown-account");
      if (country !== null && account.country !== country) return [];
      const yearly = country === null ? series.yearlyBase : series.yearly;
      if (yearly.currency !== viewCurrency(view)) {
        throw new BudgetError("entry-currency-mismatch");
      }
      return [{ series, account, yearly }];
    })
    .sort(largestFirst);
}

/** Its category, or what stands in for one. Null for a charge that needs review. */
function categoryText({ latest }: RecurringSeries, { categories }: Context): string | null {
  if (latest.type !== "spending") return TYPE_LABELS.get(latest.type ?? "") ?? null;
  return categories.find(({ id }) => id === latest.categoryId)?.name ?? null;
}

/** Transactions finds a split row by its parts, so only a plain charge narrows the list. */
function hrefOf({ accountId, latest }: RecurringSeries): string {
  const month = latest.postedOn.slice(0, 7);
  if (latest.type === "personal") return transactionsHref(month, { accountId, type: "personal" });
  if (latest.categoryId === null) return transactionsHref(month, { accountId });
  return transactionsHref(month, { accountId, type: "spending", categoryId: latest.categoryId });
}

function flagsOf(
  { status, latest, nextExpected, priceChange }: RecurringSeries,
  date: (day: string) => string,
): Flag[] {
  if (status === "stopped") {
    return [{ kind: "stopped", text: `No charge since ${date(latest.postedOn)}` }];
  }
  const missed: Flag[] =
    status === "missed"
      ? [{ kind: "missed", text: `Expected ${date(nextExpected)}, not charged` }]
      : [];
  if (priceChange === null) return missed;
  const kind = priceChange.to.minor > priceChange.from.minor ? "price-up" : "price-down";
  return [...missed, { kind, text: priceText(priceChange) }];
}

function nextOf(
  { status, nextExpected }: RecurringSeries,
  date: (day: string) => string,
): RecurringLine["next"] {
  if (status === "stopped") return null;
  const day = date(nextExpected);
  return status === "not-imported"
    ? { text: NOT_IMPORTED, note: `Due ${day}` }
    : { text: day, note: null };
}

/** A phone has the missed date in the flag alone, because it's not the next one any more. */
function nextInDetails(
  { status, nextExpected }: RecurringSeries,
  date: (day: string) => string,
): string[] {
  if (status === "stopped" || status === "missed") return [];
  const day = date(nextExpected);
  return [status === "not-imported" ? `${NOT_IMPORTED}, due ${day}` : `Next ${day}`];
}

function toLine({ series, account, yearly }: Shown, context: Context): RecurringLine {
  const { latest, varies, counted } = series;
  const date = (day: string) => shortDateAsOf(day, context.today.slice(0, 7));
  const hasStopped = series.status === "stopped";
  const notes = hasStopped
    ? []
    : [...(varies ? [AMOUNT_VARIES] : []), ...(counted ? [] : [NOT_IN_TOTAL])];
  const last = { amount: formatMoney(latest.amount), date: date(latest.postedOn) };

  return {
    id: latest.id,
    title: latest.title,
    bankText: latest.bankText,
    href: hrefOf(series),
    cadence: series.cadence === "monthly" ? "Monthly" : "Yearly",
    account: `${account.name} · Ending ${account.last_four}`,
    category: categoryText(series, context),
    last,
    next: nextOf(series, date),
    yearly: hasStopped
      ? null
      : {
          amount: yearlyText(yearly, varies),
          original:
            series.yearly.currency === yearly.currency
              ? null
              : yearlyText(series.yearly, varies),
          notes,
        },
    details: [`Last ${last.amount}, ${last.date}`, ...nextInDetails(series, date), ...notes].join(
      " · ",
    ),
    flags: flagsOf(series, date),
  };
}

/** Counts and adds up what's in the total alone, and says once of each other charge why it isn't. */
function summaryOf(shown: readonly Shown[], view: BudgetView): RecurringSummary {
  const currency = viewCurrency(view);
  const counted = shown.filter(({ series }) => series.counted);
  const count = (matches: (series: RecurringSeries) => boolean, among = shown) =>
    among.filter(({ series }) => matches(series)).length;
  const varying = count(({ varies }) => varies, counted);
  const stat = (label: string, value: number) => ({ label, value: value.toLocaleString("en-US") });

  return {
    charges: chargesText(counted.length),
    isEstimate: varying > 0,
    total: formatMoney({ minor: sumMinor(counted.map(({ yearly }) => yearly.minor)), currency }),
    notes: [
      ...totalNotes({
        varying,
        noType: count(
          ({ status, outOfDate, latest }) =>
            status !== "stopped" && !outOfDate && latest.type === null,
        ),
        outOfDate: count(({ outOfDate }) => outOfDate),
        stopped: count(({ status }) => status === "stopped"),
      }),
      ...(counted.some(({ series }) => series.yearly.currency !== currency) ? [EURO_CHARGES] : []),
    ],
    stats: [
      stat("Monthly", count(({ cadence }) => cadence === "monthly", counted)),
      stat("Yearly", count(({ cadence }) => cadence === "yearly", counted)),
      stat(NEEDS_A_LOOK, count(({ needsLook }) => needsLook)),
    ],
  };
}

/** What needs a look first, and what has stopped last. A group with nothing in it is left out. */
function groupsOf(shown: readonly Shown[], context: Context): RecurringGroup[] {
  const group = (
    title: string,
    note: string | null,
    matches: (series: RecurringSeries) => boolean,
  ): RecurringGroup => ({
    title,
    note,
    lines: shown.filter(({ series }) => matches(series)).map((one) => toLine(one, context)),
  });
  return [
    group(NEEDS_A_LOOK, null, ({ needsLook }) => needsLook),
    group("Recurring", null, ({ needsLook, status }) => !needsLook && status !== "stopped"),
    group("Stopped", "No recent charge, so not in the total.", ({ status }) => status === "stopped"),
  ].filter(({ lines }) => lines.length > 0);
}

/** Every view from one look at the rows. Finding the series converts nothing. */
export function buildRecurringScreens(
  { rows, accounts, ...context }: RecurringSource,
  views: readonly BudgetView[],
): RecurringViewData[] {
  const found = detectRecurring(rows, context.today);
  return views.map((view) => {
    const shown = shownIn(view, found, accounts);
    return {
      view,
      screen:
        shown.length === 0
          ? { status: "empty" }
          : { status: "ready", summary: summaryOf(shown, view), groups: groupsOf(shown, context) },
    };
  });
}
