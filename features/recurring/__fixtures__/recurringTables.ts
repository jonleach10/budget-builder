import { ACCOUNTS, CATEGORIES } from "@/features/budget/__fixtures__/screenTables";
import type { RecurringRow } from "../detectRecurring";

/**
 * A made-up ledger with a charge in every state the page shows, on 15 December 2026.
 * Every name, amount and ID is invented.
 */

export const TODAY = "2026-12-15";

type AccountId = (typeof ACCOUNTS)[number]["id"];

/** One merchant's charges on an account, each amount positive, oldest first. */
export function charges(
  name: string,
  account: AccountId,
  days: readonly (readonly [postedOn: string, minor: number, baseMinor?: number])[],
  extra: Partial<RecurringRow> = {},
): RecurringRow[] {
  const currency = ACCOUNTS.find(({ id }) => id === account)?.currency ?? "USD";
  return days.map(([posted_on, minor, baseMinor = minor], index) => ({
    id: `${name.toLowerCase().replaceAll(" ", "-")}-${index}`,
    account_id: account,
    posted_on,
    amount_minor: -minor,
    currency,
    description: name,
    note: null,
    base_amount_minor: -baseMinor,
    base_currency: "USD",
    type: "spending",
    category_id: "cat-entertainment",
    hidden: false,
    ppd_id: null,
    ordering_party_id: null,
    possible_duplicate: false,
    ...extra,
  }));
}

/** Its price went up, and the owner named it. */
export const STREAM = charges(
  "SAMPLE STREAM",
  "acct-card",
  [["2026-10-09", 1199], ["2026-11-09", 1199], ["2026-12-09", 1399]],
  { note: "Streaming" },
);

const US_ROWS = [
  // Expected on 20 November, and the account's rows reach 5 December.
  ...charges("SAMPLE GYM CLUB", "acct-checking", [["2026-08-20", 4200], ["2026-09-20", 4200], ["2026-10-20", 4200]], { category_id: "cat-health" }),
  ...STREAM,
  ...charges("SAMPLE LANDLORD", "acct-checking", [["2026-10-01", 185_000], ["2026-11-01", 185_000], ["2026-12-01", 185_000]], { note: "Rent", category_id: "cat-housing", ppd_id: "0000000002" }),
  ...charges("SAMPLE POWER CO", "acct-checking", [["2026-09-05", 8412], ["2026-10-05", 9730], ["2026-11-05", 7655], ["2026-12-05", 10_120]], { category_id: "cat-housing", ppd_id: "0000000001" }),
  ...charges("SAMPLE AUTO COVER", "acct-card", [["2025-06-22", 61_200], ["2026-06-22", 61_200]], { category_id: "cat-insurance" }),
  // Expected on 8 December, and nothing on the account is newer than 8 November.
  ...charges("SAMPLE NEWS DIGEST", "acct-savings", [["2026-09-08", 900], ["2026-10-08", 900], ["2026-11-08", 900]]),
  ...charges("SAMPLE CLOUD STORAGE", "acct-card", [["2026-10-12", 299], ["2026-11-12", 299], ["2026-12-12", 299]], { type: null, category_id: null }),
  // Expected on 14 October, and again on 14 November.
  ...charges("SAMPLE MEAL KIT", "acct-card", [["2026-07-14", 6400], ["2026-08-14", 6400], ["2026-09-14", 6400]], { category_id: "cat-groceries" }),
];

const GERMAN_ROWS = [
  ...charges("BEISPIEL HAUSVERWALTUNG", "acct-giro", [["2026-10-01", 115_000, 123_000], ["2026-11-01", 115_000, 124_000], ["2026-12-01", 115_000, 124_775]], { note: "Miete", category_id: "cat-housing" }),
  ...charges("MUSTER MOBILFUNK", "acct-giro", [["2026-10-04", 1999, 2169], ["2026-11-04", 1999, 2169], ["2026-12-04", 2299, 2494]]),
];

export const ROWS = [...US_ROWS, ...GERMAN_ROWS];

/** Every table the page reads. */
export function recurringTables(rows: readonly RecurringRow[] = ROWS) {
  return {
    accounts: ACCOUNTS.map((account) => ({ ...account })),
    categories: CATEGORIES,
    transactions: rows,
  };
}
