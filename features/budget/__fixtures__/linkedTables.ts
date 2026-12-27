import { convertMoney } from "@/features/fx/convertMoney";
import type { StoredPart } from "@/features/splits/readParts";
import { ACCOUNTS, CATEGORIES, joinedAccount } from "./screenTables";

/**
 * Made-up stored rows, links and parts, as the screens' loaders read them, for
 * the figures reimbursements and splits change. Nothing here is real.
 */

type RowOptions = {
  postedOn: string;
  minor: number;
  type: string | null;
  /** A category's name, in lower case. */
  category?: string;
  account?: (typeof ACCOUNTS)[number]["id"];
  /** The locked rate to USD. */
  rate?: string;
  hidden?: boolean;
};

export type StoredRow = ReturnType<typeof storedRow>;

/** Locks the USD amount at the row's own rate, as import does. */
export function storedRow(
  id: string,
  {
    postedOn,
    minor,
    type,
    category,
    account = "acct-checking",
    rate = "1",
    hidden = false,
  }: RowOptions,
) {
  const currency = account === "acct-giro" || account === "acct-de-empty" ? "EUR" : "USD";
  return {
    id,
    account_id: account as string,
    account: joinedAccount(account),
    posted_on: postedOn,
    amount_minor: minor,
    /** The bank's running balance, for a row on Savings that a test gives one. */
    balance_minor: null as number | null,
    currency,
    description: `SAMPLE ${id.toUpperCase()}`,
    note: null as string | null,
    base_amount_minor: convertMoney({ minor, currency }, rate, "USD").minor,
    base_currency: "USD",
    base_rate: rate,
    type,
    category_id: category === undefined ? null : `cat-${category}`,
    hidden,
    ppd_id: null,
    ordering_party_id: null,
    // Transactions lists these too.
    purpose: null,
    original_amount_minor: null,
    original_currency: null,
    bank_type: null,
    bank_category: null,
    transfer_pair_id: null as string | null,
    trip_id: null as string | null,
    trip_category_id: null as string | null,
    parts: [] as StoredPart[],
  };
}

/** A part with no category is Personal. */
type PartOption = readonly [name: string | null, minor: number, category: string | null];

/** A row the owner split, with its parts as the read joins them, last one first. */
export function splitRow(
  id: string,
  options: Omit<RowOptions, "type" | "category">,
  parts: readonly PartOption[],
): StoredRow {
  return {
    ...storedRow(id, { ...options, type: "split" }),
    parts: parts
      .map(([note, amount_minor, category], position) => ({
        id: `${id}-part-${position}`,
        position,
        amount_minor,
        type: category === null ? "personal" : "spending",
        category_id: category === null ? null : `cat-${category}`,
        note,
      }))
      .reverse(),
  };
}

/** A stored link with both its rows, as the read joins them. */
export function storedLink(
  moneyIn: StoredRow,
  moneyOut: StoredRow,
  amountMinor: number,
  countedMinor = amountMinor,
) {
  return {
    reimbursement_id: moneyIn.id,
    payment_id: moneyOut.id,
    amount_minor: amountMinor,
    counted_minor: countedMinor,
    reimbursement: moneyIn,
    payment: moneyOut,
  };
}

/** A balance the owner entered for the end of a day. */
export function storedEntry(
  account: (typeof ACCOUNTS)[number]["id"],
  balanceOn: string,
  minor: number,
) {
  return {
    id: `entry-${account}-${balanceOn}`,
    account_id: account as string,
    balance_on: balanceOn,
    amount_minor: minor,
  };
}

/** Every table the screens read, with Dining budgeted at 500.00 in each country in October 2026. */
export function linkedTables(
  transactions: readonly StoredRow[],
  links: readonly ReturnType<typeof storedLink>[],
  entries: readonly ReturnType<typeof storedEntry>[] = [],
) {
  return {
    savings_balances: entries,
    accounts: ACCOUNTS,
    categories: CATEGORIES,
    budget_amounts: (["US", "DE"] as const).map((country) => ({
      month: "2026-10",
      country,
      category_id: "cat-dining",
      amount_minor: 50000,
    })),
    fx_rates: ["2026-10-01", "2026-11-01"].map((rate_date) => ({
      base: "EUR",
      quote: "USD",
      rate_date,
      rate: "1.08",
    })),
    transactions,
    reimbursement_links: links,
  };
}
