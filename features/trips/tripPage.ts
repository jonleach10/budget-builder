import { monthName, shortDate, shortDateAsOf } from "@/features/budget/months";
import { usedPercent } from "@/features/budget/viewFigures";
import type { TransactionType } from "@/features/categorize/transactionType";
import { convertMoney } from "@/features/fx/convertMoney";
import { countingLinksByRow } from "@/features/reimbursements/countedAmounts";
import type { NamedLink } from "@/features/reimbursements/readLinks";
import { TYPE_LABELS } from "@/features/rules/rules";
import { shownAccounts } from "@/features/settings/shownCountries";
import { rowTitle, type RowTitle } from "@/features/transactions/rowTitle";
import { formatMoney, sumMinor } from "@/lib/money";
import { inPositionOrder } from "@/lib/ordering";
import { rowsIn, tripLedger, type StoredTripRow, type TripLedgerRow } from "./tripLedger";
import type { TripCategoryRecord, TripRecord, TripsSource } from "./tripsList";
import {
  dollars,
  hiddenAccountsText,
  leftNote,
  leftText,
  leftWords,
  noRowsText,
  notInTotalText,
  plainDollars,
  rowsText,
  tripSubtitle,
  type LeftText,
} from "./tripTexts";
import {
  countsInTrip,
  lineIdOf,
  tripTotals,
  type TripCategoryTotal,
  type TripTotals,
} from "./tripTotals";

/** One of the trip's rows, or one part of a split one, as its page lists it. */
export type TripPageRow = RowTitle & {
  id: string;
  /** The bank row's, which Edit Row opens. */
  rowId: string;
  date: string;
  account: string;
  /** Null for none. */
  tripCategory: string | null;
  /** The bank's amount in dollars, with a German row's euros under it. */
  amount: string;
  original: string | null;
  /** What the trip adds up, or null when it isn't in the total. */
  counted: string | null;
  /** Why it isn't. */
  status: string | null;
  /** Each time money came back for it, whatever month that was in. */
  paidBack: string[];
};

export type TripPageMonth = {
  month: string;
  name: string;
  rows: string;
  counted: string;
  /** Newest first. */
  lines: TripPageRow[];
};

export type TripPageCategory = {
  /** Null for the rows with no trip category, which can't have a plan. */
  id: string | null;
  name: string;
  spent: string;
  /** What the Planned field holds, blank with no plan. */
  plannedInput: string;
  /** Null without a plan. */
  left: LeftText | null;
  used: { percent: number; label: string } | null;
};

/** A trip category in the list where they're ordered, renamed and deleted. */
type OrderedTripCategory = {
  id: string;
  name: string;
  position: number;
  /** Its planned amount, or null without one. */
  planned: string | null;
  plannedMinor: number | null;
  /** Bank rows with something in it, hidden ones too. */
  transactions: number;
  /** A delete takes nothing with it when it has no rows and no plan, so it doesn't ask. */
  asksBeforeDelete: boolean;
};

export type TripPage = {
  id: string;
  name: string;
  subtitle: string;
  /** What the total leaves out. */
  notices: string[];
  summary: {
    spent: string;
    /** Such as "$216.00 left", or how many rows with no plan. */
    beside: string;
    hint: string;
    /** Null with no planned amounts. */
    plan: { planned: string; left: LeftText; used: { percent: number; label: string } } | null;
    countedRows: string;
  };
  categories: TripPageCategory[];
  /** Why the Left column doesn't add up to the trip's Left. */
  leftNote: string | null;
  /** Newest first. */
  months: TripPageMonth[];
  /** What to say in place of the rows, or null when there are some. */
  empty: { title: string; text: string } | null;
  ordered: OrderedTripCategory[];
  /** Bank rows with something in the trip, hidden ones too: the ones that leave when it's deleted. */
  transactions: number;
};

type TripPageSource = Omit<TripsSource, "trips" | "links"> & {
  trip: TripRecord;
  links: readonly NamedLink[];
};

const NO_TRIP_CATEGORY = "No Trip Category";
const STILL_IN_BUDGET = "Rows still count in their monthly budgets.";
const ENTER_A_PLAN = "Enter a planned amount for a trip category to see what's left.";

function usedOf(spent: number, planned: number) {
  const percent = usedPercent(spent, planned);
  return { percent: Math.min(percent, 100), label: `${percent}% used` };
}

function statusOf({ type }: { type: TransactionType | null }): string {
  // A Spending row that isn't in the total has no category.
  if (type === null || type === "spending") return "Needs Review";
  return TYPE_LABELS.get(type) ?? "";
}

/**
 * In dollars at the payment's own rate. Each one is rounded by itself, so two of them
 * on a euro payment can be a cent off what counts.
 */
function paidBackNote(
  { payment, reimbursement, countedMinor }: NamedLink,
  accountNames: ReadonlyMap<string, string>,
): string {
  const cameOff = convertMoney(
    { minor: countedMinor, currency: payment.amount.currency },
    payment.baseRate,
    payment.base.currency,
  );
  const day = shortDateAsOf(reimbursement.postedOn, payment.postedOn.slice(0, 7));
  // A hidden account has no name here, so the note doesn't give one away.
  const account = accountNames.get(reimbursement.accountId);
  const note = `Paid back ${formatMoney(cameOff)} on ${day}`;
  return account === undefined ? note : `${note}, ${account}`;
}

function rowOf(
  line: TripLedgerRow,
  categoryNames: ReadonlyMap<string, string>,
  paidBack: string[],
): TripPageRow {
  const { amount, base, countedBase, tripCategoryId } = line;
  const counts = countsInTrip(line);
  return {
    id: lineIdOf(line),
    rowId: line.id,
    ...rowTitle(line),
    date: shortDate(line.postedOn),
    account: line.account,
    tripCategory: tripCategoryId === null ? null : (categoryNames.get(tripCategoryId) ?? null),
    amount: formatMoney(base),
    original: amount.currency === base.currency ? null : formatMoney(amount),
    counted: counts ? dollars(-countedBase.minor) : null,
    status: counts ? null : statusOf(line),
    paidBack,
  };
}

function categoryLine({ categoryId, name, spent, planned, left }: TripCategoryTotal): TripPageCategory {
  return {
    id: categoryId,
    name: name ?? NO_TRIP_CATEGORY,
    spent: dollars(spent),
    plannedInput: planned === null ? "" : plainDollars(planned),
    left: leftText(left),
    used: planned === null ? null : usedOf(spent, planned),
  };
}

function summaryOf(
  { total, planned, left, rows, countedRows }: TripTotals,
  canPlan: boolean,
): TripPage["summary"] {
  const figures = { spent: dollars(total), countedRows: countedRows.toLocaleString("en-US") };
  if (planned === null || left === null) {
    return {
      ...figures,
      beside: `across ${rowsText(rows)}`,
      hint: canPlan ? ENTER_A_PLAN : STILL_IN_BUDGET,
      plan: null,
    };
  }
  return {
    ...figures,
    beside: leftWords(left),
    hint: STILL_IN_BUDGET,
    plan: {
      planned: dollars(planned),
      left: { text: dollars(left), over: left < 0 },
      used: usedOf(total, planned),
    },
  };
}

function monthsOf(
  { byMonth }: TripTotals,
  shown: readonly TripLedgerRow[],
  toRow: (line: TripLedgerRow) => TripPageRow,
): TripPageMonth[] {
  const byId = new Map(shown.map((line) => [lineIdOf(line), line]));
  return byMonth
    .map(({ month, total, rows, lineIds }) => ({
      month,
      name: monthName(month),
      rows: rowsText(rows),
      counted: dollars(total),
      // Sorting keeps the order of lines from one day, so a split row's parts stay together.
      lines: lineIds
        .flatMap((id) => byId.get(id) ?? [])
        .sort((a, b) => b.postedOn.localeCompare(a.postedOn))
        .map(toRow),
    }))
    .reverse();
}

function orderedCategories(
  tripId: string,
  categories: readonly TripCategoryRecord[],
  rows: readonly StoredTripRow[],
): OrderedTripCategory[] {
  return inPositionOrder(categories).map(({ id, name, position, plannedMinor }) => {
    const transactions = rowsIn(rows, tripId, id).length;
    return {
      id,
      name,
      position,
      planned: plannedMinor === null ? null : dollars(plannedMinor),
      plannedMinor,
      transactions,
      asksBeforeDelete: transactions > 0 || plannedMinor !== null,
    };
  });
}

/** The whole page of one trip, from every row that may have something in it. */
export function buildTripPage({ trip, tripCategories, rows, ...context }: TripPageSource): TripPage {
  const { accounts, links, countries } = context;
  const mine = rowsIn(rows, trip.id);
  const categories = tripCategories.filter(({ tripId }) => tripId === trip.id);
  const ledger = tripLedger(mine, context).filter(({ tripId }) => tripId === trip.id);
  const totals = tripTotals({ rows: ledger, categories });
  const shown = ledger.filter(({ onShownAccount }) => onShownAccount);

  const categoryNames = new Map(categories.map(({ id, name }) => [id, name]));
  const accountNames = new Map(
    shownAccounts(accounts, countries).map(({ id, name }) => [id, name]),
  );
  const linksById = countingLinksByRow(links);
  const toRow = (line: TripLedgerRow) =>
    rowOf(
      line,
      categoryNames,
      (line.type === "spending" ? (linksById.get(line.id) ?? []) : [])
        .toSorted((a, b) => a.reimbursement.postedOn.localeCompare(b.reimbursement.postedOn))
        .map((link) => paidBackNote(link, accountNames)),
    );

  const unplanned = sumMinor(
    totals.byCategory.filter(({ planned }) => planned === null).map(({ spent }) => spent),
  );
  return {
    id: trip.id,
    name: trip.name,
    subtitle: tripSubtitle(
      totals.rows,
      totals.byMonth.map(({ month }) => month),
      mine.length,
    ),
    notices: [
      notInTotalText(totals.notInTotal),
      hiddenAccountsText(totals.onHiddenAccounts, totals.planned !== null),
    ].flatMap((text) => text ?? []),
    summary: summaryOf(totals, categories.length > 0),
    categories: totals.byCategory.map(categoryLine),
    leftNote: totals.planned === null ? null : leftNote(unplanned),
    months: monthsOf(totals, shown, toRow),
    empty: noRowsText(totals.rows, mine.length),
    ordered: orderedCategories(trip.id, categories, mine),
    transactions: mine.length,
  };
}
