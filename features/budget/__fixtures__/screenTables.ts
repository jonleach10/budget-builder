import { addMonths } from "../months";

/**
 * Made-up tables for the screen loaders' tests, shaped like the sandbox seed:
 * three US accounts, a German one, and a German one with no rows. Every value is
 * invented. The same options always give the same tables.
 */

export const CURRENT = "2026-12";
export const TODAY = "2026-12-15";

export const ACCOUNTS = [
  { id: "acct-checking", name: "Sandbox Checking", last_four: "1111", country: "US", currency: "USD", format: "chase-bank", is_savings: false },
  { id: "acct-savings", name: "Sandbox Savings", last_four: "4444", country: "US", currency: "USD", format: "chase-bank", is_savings: true },
  { id: "acct-card", name: "Sandbox Card", last_four: "2222", country: "US", currency: "USD", format: "chase-card", is_savings: false },
  { id: "acct-giro", name: "Sandbox Girokonto", last_four: "3333", country: "DE", currency: "EUR", format: "commerzbank", is_savings: false },
  { id: "acct-de-empty", name: "Sandbox Commerzbank Savings", last_four: "5555", country: "DE", currency: "EUR", format: "commerzbank", is_savings: true },
] as const;

/** A row's account as the savings read joins it, which `recordingClient` looks for on the row. */
export function joinedAccount(accountId: string) {
  const { id, format, is_savings } = ACCOUNTS.find((account) => account.id === accountId) ?? ACCOUNTS[0];
  return { id, format, is_savings };
}

const SAVINGS_OPENING_BALANCE = 5_000_000;

const CATEGORY_NAMES = [
  "Groceries",
  "Dining",
  "Shopping",
  "Gas",
  "Housing",
  "Insurance",
  "Entertainment",
  "Travel",
  "Health",
];

export const CATEGORIES = CATEGORY_NAMES.map((name, position) => ({
  id: `cat-${name.toLowerCase()}`,
  name,
  position,
}));

/** Rows a month on each account, about 122 in all, as the seed has. */
const ROWS_A_MONTH: Record<string, number> = {
  "acct-checking": 25,
  "acct-savings": 5,
  "acct-card": 58,
  "acct-giro": 34,
};

const TYPES = [
  "spending",
  "spending",
  "spending",
  null,
  "spending",
  "income",
  "transfer",
  "spending",
  "saved",
  "personal",
  "spending",
] as const;

const MERCHANTS = [
  "SAMPLE GROCER 0042",
  "SAMPLE DINER",
  "SAMPLE FUEL STOP",
  "SAMPLE BOOKSHOP",
  "SAMPLE GIFT SHOP",
  "SAMPLE LANDLORD",
  "SAMPLE PAYROLL",
  "SAMPLE TRANSFER",
];

/** A made-up id whose order has nothing to do with the date, as a UUID's hasn't. */
function idFor(n: number): string {
  const mixed = (Math.imul(n + 1, 2654435761) >>> 0).toString(16);
  return `${mixed.padStart(8, "0")}-${String(n).padStart(6, "0")}`;
}

export type ScreenTableOptions = {
  /** Months with rows, ending at the current month. */
  months: number;
  /** A month with no rows, counted back from the current month. */
  emptyMonthsAgo?: number;
  /** Rows a month, as a multiple of the seed's. Default 1. */
  density?: number;
};

/** The default seed: 4 months with rows and one empty, 488 rows. */
export const SEED: ScreenTableOptions = { months: 5, emptyMonthsAgo: 3 };

/** Ten times the seed, as years of statements would add: 40 months, 4,880 rows. */
export const TEN_TIMES: ScreenTableOptions = { months: 40 };

/**
 * About 490 rows a month for a year and a month, so every quarter of the trend
 * passes a 1,000-row page, as the bench's scale 10 does for most of them.
 */
export const DENSE: ScreenTableOptions = { months: 13, density: 4 };

export function screenTables({ months, emptyMonthsAgo, density = 1 }: ScreenTableOptions) {
  const transactions: Record<string, unknown>[] = [];
  const budgetAmounts: Record<string, unknown>[] = [];
  const rates: Record<string, unknown>[] = [];
  let n = 0;
  let savingsBalance = SAVINGS_OPENING_BALANCE;

  for (let ago = months - 1; ago >= 0; ago -= 1) {
    const month = addMonths(CURRENT, -ago);

    for (const [country, names] of [
      ["US", ["Groceries", "Dining", "Shopping", "Gas", "Housing"]],
      ["DE", ["Groceries", "Housing", "Insurance"]],
    ] as const) {
      names.forEach((name, index) =>
        budgetAmounts.push({
          month,
          country,
          category_id: `cat-${name.toLowerCase()}`,
          amount_minor: 10_000 * (index + 2),
        }),
      );
    }
    for (const day of ["01", "02", "03"]) {
      rates.push({
        base: "EUR",
        quote: "USD",
        rate_date: `${month}-${day}`,
        rate: "1.08",
      });
    }

    if (ago === emptyMonthsAgo) continue;
    for (const [accountId, count] of Object.entries(ROWS_A_MONTH)) {
      const german = accountId === "acct-giro";
      for (let index = 0; index < count * density; index += 1) {
        n += 1;
        const type = TYPES[n % TYPES.length];
        const merchant = MERCHANTS[n % MERCHANTS.length];
        const minor = (n % 9) * 1_111 + 499;
        const amount = type === "income" ? minor : -minor;
        const categorised = type === "spending" && n % 6 !== 0;
        // A card purchase made in euros, which the bank records the original of.
        const abroad = accountId === "acct-card" && n % 11 === 4;
        const day = String((index % 27) + 1).padStart(2, "0");
        const inSavings = accountId === "acct-savings";
        if (inSavings) savingsBalance += amount;
        transactions.push({
          id: idFor(n),
          account_id: accountId,
          account: joinedAccount(accountId),
          fingerprint: `fingerprint-${String(n).padStart(6, "0")}`.repeat(2),
          posted_on: `${month}-${day}`,
          purchased_on: null,
          amount_minor: amount,
          currency: german ? "EUR" : "USD",
          description: `${merchant} ${german ? "SEPA" : "PURCHASE"} ${n % 50}`,
          purpose: german ? `Made-up purpose ${n % 17}` : null,
          original_amount_minor: abroad ? Math.round(minor * 0.9) : null,
          original_currency: abroad ? "EUR" : null,
          original_rate: abroad ? "1.11" : null,
          bank_type: german ? "Lastschrift" : "Sale",
          bank_category: german ? null : "Shopping",
          ppd_id: n % 5 === 0 ? `PPD${n % 4}` : null,
          ordering_party_id: null,
          transfer_number: null,
          balance_minor: inSavings ? savingsBalance : null,
          base_amount_minor: german ? Math.round(amount * 1.08) : amount,
          base_currency: "USD",
          type,
          category_id: categorised ? CATEGORIES[n % 5].id : null,
          category_source: categorised ? "manual" : null,
          suggested_category_id: null,
          note: n % 7 === 0 ? `Made-up label ${n % 3}` : null,
          hidden: n % 13 === 0,
          possible_duplicate: false,
          transfer_pair_id: n % 20 < 2 ? `pair-${Math.floor(n / 20)}` : null,
          trip_id: null,
          trip_category_id: null,
          // No row here is split, so the figures are the ones from before splits.
          parts: [],
        });
      }
    }
  }

  return {
    accounts: ACCOUNTS.map((account) => ({ ...account })),
    categories: CATEGORIES,
    budget_amounts: budgetAmounts,
    fx_rates: rates,
    transactions,
  };
}
