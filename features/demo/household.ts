import { addDays } from "@/features/fx/dates";
import { addMonths } from "@/features/budget/months";
import { seededRandom } from "@/lib/seededRandom";
import { MONTHS } from "./settings";
import {
  chaseBankFile,
  chaseCardFile,
  commerzbankFile,
  type BankRow,
  type CardRow,
  type GermanRow,
} from "./statements";

/**
 * The demo's made-up household: two people in the US who kept an apartment in Berlin.
 * Every name, number and row is invented. The viewers read English, so the German
 * account's rows do too.
 */

export const ACCOUNTS = [
  { name: "Everyday Checking", last_four: "1001", format: "chase-bank", currency: "USD", country: "US", is_savings: false },
  { name: "Rainy Day Savings", last_four: "2002", format: "chase-bank", currency: "USD", country: "US", is_savings: true },
  { name: "Rewards Card", last_four: "3003", format: "chase-card", currency: "USD", country: "US", is_savings: false },
  { name: "Berlin Checking", last_four: "3333", format: "commerzbank", currency: "EUR", country: "DE", is_savings: false },
  { name: "Berlin Savings", last_four: "4444", format: "commerzbank", currency: "EUR", country: "DE", is_savings: true },
] as const;

/** Typed in, because the Berlin savings account sends no statements. */
export const BERLIN_SAVINGS = { account: "Berlin Savings", monthly: 15_000, newest: 640_000 };

export const CATEGORIES = [
  "Housing",
  "Groceries",
  "Dining",
  "Gas",
  "Utilities",
  "Subscriptions",
  "Shopping",
  "Health",
  "Entertainment",
] as const;

type Category = (typeof CATEGORIES)[number];

/** One trip with a plan, so a row's dialog has one to choose. */
export const TRIP = {
  name: "Lake Weekend",
  categories: [
    ["Lodging", 48_000],
    ["Food", 20_000],
    ["Activities", 12_000],
  ],
} as const;

export const BUDGET: Readonly<Record<"US" | "DE", Partial<Record<Category, number>>>> = {
  US: {
    Housing: 195_000,
    Groceries: 72_000,
    Dining: 32_000,
    Gas: 18_000,
    Utilities: 26_000,
    Subscriptions: 5_500,
    Shopping: 30_000,
    Health: 12_000,
    Entertainment: 12_000,
  },
  DE: { Housing: 98_000, Groceries: 22_000, Dining: 9_000, Utilities: 11_000 },
};

/** What a row's text starts with, and what the household decided about it. */
export const RULES: readonly (readonly [text: string, gives: Category | "income"])[] = [
  ["NORTHWIND LABS PAYROLL", "income"],
  ["CEDAR COURT APARTMENTS", "Housing"],
  ["CITY LIGHT & POWER", "Utilities"],
  ["CLEARWAY INTERNET", "Utilities"],
  ["MAPLE STREET MARKET", "Groceries"],
  ["FRESH ACRE GROCERS", "Groceries"],
  ["BLUE DOOR COFFEE", "Dining"],
  ["LUCKY FORK NOODLES", "Dining"],
  ["ROSA'S TAQUERIA", "Dining"],
  ["SUMMIT FUEL", "Gas"],
  ["STREAMBOX", "Subscriptions"],
  ["DAILY LEDGER NEWS", "Subscriptions"],
  ["HOLLOW OAK HARDWARE", "Shopping"],
  ["FERN & FABLE BOOKS", "Shopping"],
  ["WILLOW PHARMACY", "Health"],
  ["GRAND AVENUE CINEMA", "Entertainment"],
  ["INTEREST PAYMENT", "income"],
  ["Apartment Rent", "Housing"],
  ["Building Utilities", "Utilities"],
  ["Apartment Sublet", "income"],
  ["Corner Bakery", "Dining"],
  ["Market Hall Grocery", "Groceries"],
];

/** A shop the household goes to: how often in a month, and about how much each time. */
type Shop = { name: string; category: string; times: number; typical: number };

const CARD_SHOPS: readonly Shop[] = [
  { name: "MAPLE STREET MARKET", category: "Groceries", times: 5, typical: 8_900 },
  { name: "FRESH ACRE GROCERS", category: "Groceries", times: 3, typical: 6_200 },
  { name: "BLUE DOOR COFFEE", category: "Food & Drink", times: 7, typical: 950 },
  { name: "LUCKY FORK NOODLES", category: "Food & Drink", times: 3, typical: 3_800 },
  { name: "ROSA'S TAQUERIA", category: "Food & Drink", times: 2, typical: 4_600 },
  { name: "SUMMIT FUEL", category: "Gas", times: 3, typical: 4_700 },
  { name: "HOLLOW OAK HARDWARE", category: "Home", times: 1, typical: 7_400 },
  { name: "FERN & FABLE BOOKS", category: "Shopping", times: 2, typical: 3_100 },
  { name: "WILLOW PHARMACY", category: "Health & Wellness", times: 2, typical: 2_900 },
  { name: "GRAND AVENUE CINEMA", category: "Entertainment", times: 1, typical: 5_200 },
];

/** No rule knows these, so they wait in the Review Inbox. */
const NEW_SHOPS: readonly Shop[] = [
  { name: "PINE RIDGE OUTFITTERS", category: "Shopping", times: 3, typical: 8_600 },
  { name: "HARBOR LANE BISTRO", category: "Food & Drink", times: 5, typical: 6_400 },
  { name: "SUNNY SIDE PET SUPPLY", category: "Shopping", times: 3, typical: 4_100 },
];

const BERLIN_SHOPS: readonly Shop[] = [
  { name: "Market Hall Grocery", category: "Groceries", times: 4, typical: 4_300 },
  { name: "Corner Bakery", category: "Restaurants", times: 5, typical: 1_150 },
];

const LAST_DAY = 27;
const TO_SAVINGS = 60_000;

/** Seeded by the month and the shop, so the same month always has the same rows. */
function randomFor(seed: string): () => number {
  return seededRandom([...seed].reduce((sum, letter) => Math.imul(sum ^ letter.charCodeAt(0), 16_777_619), 2_166_136_261));
}

const on = (month: string, day: number) => `${month}-${String(day).padStart(2, "0")}`;

/** Spread over the month, so no week is empty and no two visits look copied. */
function visits(month: string, shop: Shop): { date: string; minor: number }[] {
  const random = randomFor(`${month} ${shop.name}`);
  const gap = LAST_DAY / shop.times;
  return Array.from({ length: shop.times }, (_, index) => ({
    date: on(month, 1 + Math.floor(index * gap + random() * gap)),
    minor: -Math.round(shop.typical * (0.65 + random() * 0.7)),
  }));
}

function cardRows(month: string, isNewest: boolean): CardRow[] {
  const sale = (date: string, description: string, category: string, minor: number): CardRow => ({
    date,
    postDate: addDays(date, 1),
    description,
    category,
    type: "Sale",
    minor,
    memo: "",
  });
  return [
    ...[...CARD_SHOPS, ...(isNewest ? NEW_SHOPS : [])].flatMap((shop) =>
      visits(month, shop).map(({ date, minor }) => sale(date, shop.name, shop.category, minor)),
    ),
    sale(on(month, 6), "STREAMBOX", "Entertainment", -1_799),
    sale(on(month, 11), "DAILY LEDGER NEWS", "Entertainment", -1_200),
  ];
}

const sumOf = (rows: readonly { minor: number }[]) => rows.reduce((sum, { minor }) => sum + minor, 0);

/** Pays off last month's card, all but what `undecidedCardRows` adds to it, so both sides of each payment match. */
function cardPayment(month: string, firstMonth: string): number | null {
  return month === firstMonth ? null : -sumOf(cardRows(addMonths(month, -1), false));
}

const transferNumber = (month: string) => `${month.replace("-", "")}00001`;

function checkingRows(month: string, firstMonth: string): BankRow[] {
  const monthNumber = month.slice(5);
  const random = randomFor(`${month} power`);
  const payment = cardPayment(month, firstMonth);
  const debit = (day: number, description: string, minor: number): BankRow => ({
    date: on(month, day),
    description: `${description}   WEB PMTS                    PPD ID: 9000000001`,
    minor,
    type: "ACH_DEBIT",
  });
  const payroll = (day: number): BankRow => ({
    date: on(month, day),
    description: "NORTHWIND LABS PAYROLL   DIRECT DEP             PPD ID: 9000000002",
    minor: 312_000,
    type: "ACH_CREDIT",
  });
  return [
    payroll(1),
    payroll(15),
    debit(2, "CEDAR COURT APARTMENTS", -195_000),
    debit(9, "CITY LIGHT & POWER", -Math.round(11_000 + random() * 7_000)),
    debit(12, "CLEARWAY INTERNET", -6_500),
    {
      date: on(month, 4),
      description: `Online Transfer to  SAV ...2002 transaction#: ${transferNumber(month)} ${monthNumber}/04`,
      minor: -TO_SAVINGS,
      type: "ACCT_XFER",
    },
    ...(payment === null ? [] : [debit(8, "REWARDS CARD AUTOPAY", -payment)]),
  ];
}

function savingsRows(month: string): BankRow[] {
  return [
    {
      date: on(month, 4),
      description: `Online Transfer from  CHK ...1001 transaction#: ${transferNumber(month)}`,
      minor: TO_SAVINGS,
      type: "ACCT_XFER",
    },
    { date: on(month, LAST_DAY), description: "INTEREST PAYMENT", minor: 1_840, type: "MISC_CREDIT" },
  ];
}

function cardPaymentRow(month: string, firstMonth: string): CardRow[] {
  const payment = cardPayment(month, firstMonth);
  if (payment === null) return [];
  const date = on(month, 8);
  return [
    { date, postDate: date, description: "Payment Thank You-Mobile", category: "", type: "Payment", minor: payment, memo: "" },
  ];
}

function berlinRows(month: string): GermanRow[] {
  const row = (
    date: string,
    recipient: string,
    { type, category, minor }: Pick<GermanRow, "type" | "category" | "minor">,
  ): GermanRow => ({ date, type, bookingText: recipient, minor, category, sender: "", recipient, purpose: "" });
  return [
    {
      ...row(on(month, 1), "", { type: "Credit", category: "Income", minor: 145_000 }),
      bookingText: "Apartment Sublet",
      sender: "Apartment Sublet",
    },
    row(on(month, 3), "Apartment Rent", { type: "Transfer", category: "Housing", minor: -98_000 }),
    row(on(month, 7), "Building Utilities", { type: "Debit", category: "Housing", minor: -10_400 }),
    ...BERLIN_SHOPS.flatMap((shop) =>
      visits(month, shop).map(({ date, minor }) =>
        row(date, shop.name, { type: "Debit", category: shop.category, minor }),
      ),
    ),
  ];
}

/** Money back from a friend. The household said what it is, and not yet which payment it's for. */
export const PAID_BACK = "ZELLE PAYMENT FROM ALEX MORGAN";

/**
 * One row or two for each of the Review Inbox's other tabs, in the month before the newest,
 * so the month on screen keeps its figures: a coffee charged twice, a shop that gave only a
 * card number, a move to savings with no transfer number, and money back.
 */
function undecidedCardRows(month: string): CardRow[] {
  const sale = (day: number, description: string, category: string, minor: number): CardRow => ({
    date: on(month, day),
    postDate: on(month, day + 1),
    description,
    category,
    type: "Sale",
    minor,
    memo: "",
  });
  return [
    sale(18, "BLUE DOOR COFFEE", "Food & Drink", -1_180),
    sale(18, "BLUE DOOR COFFEE", "Food & Drink", -1_180),
    sale(21, "XXXX XXXX XXXX 0000", "Shopping", -2_450),
  ];
}

function undecidedBankRows(month: string): Record<"checking" | "savings", BankRow[]> {
  return {
    checking: [
      { date: on(month, 13), description: PAID_BACK, minor: 4_600, type: "QUICKPAY_CREDIT" },
      { date: on(month, 19), description: "WITHDRAWAL", minor: -15_000, type: "MISC_DEBIT" },
    ],
    savings: [{ date: on(month, 20), description: "DEPOSIT", minor: 15_000, type: "DEPOSIT" }],
  };
}

export type StatementFile = { name: string; text: string };

/** The months the sample data covers, oldest first, as YYYY-MM. */
export function monthsUpTo(today: string): string[] {
  const current = today.slice(0, 7);
  return Array.from({ length: MONTHS }, (_, index) => addMonths(current, index + 1 - MONTHS));
}

/** The household's statements up to a day, as its two banks would give them. */
export function statementsUpTo(lastDay: string, today: string): StatementFile[] {
  const months = monthsUpTo(today);
  const [first] = months;
  const [beforeNewest, newest] = months.slice(-2);
  const undecided = undecidedBankRows(beforeNewest);
  const upTo = <Row extends { date: string; postDate?: string }>(rowsFor: (month: string) => Row[]) =>
    months.flatMap(rowsFor).filter(({ date, postDate }) => (postDate ?? date) <= lastDay);

  return [
    {
      name: "Chase1001_Activity.csv",
      text: chaseBankFile(
        upTo((month) => [...checkingRows(month, first), ...(month === beforeNewest ? undecided.checking : [])]),
        412_000,
      ),
    },
    {
      name: "Chase2002_Activity.csv",
      text: chaseBankFile(
        upTo((month) => [...savingsRows(month), ...(month === beforeNewest ? undecided.savings : [])]),
        1_250_000,
      ),
    },
    {
      name: "Chase3003_Activity.csv",
      text: chaseCardFile(
        upTo((month) => [
          ...cardRows(month, month === newest),
          ...cardPaymentRow(month, first),
          ...(month === beforeNewest ? undecidedCardRows(month) : []),
        ]),
      ),
    },
    { name: "Berlin3333_export.csv", text: commerzbankFile(upTo(berlinRows)) },
  ];
}
