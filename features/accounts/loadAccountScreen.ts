import type { SupabaseClient } from "@supabase/supabase-js";
import { serverClient } from "@/features/auth/requireSession";
import {
  orNull,
  readCategories,
  readList,
  TRANSACTION_COLUMNS,
  type CountriesRead,
} from "@/features/budget/readScreens";
import { addMonths } from "@/features/budget/months";
import { reportFrom } from "@/features/monitoring/report";
import { readReimbursementLinks } from "@/features/reimbursements/readLinks";
import { shownAccounts } from "@/features/settings/shownCountries";
import {
  LONG_READ,
  readAllRows,
  type CountOption,
  type RowQuery,
} from "@/lib/readAllRows";
import { settle, unsettle } from "@/lib/settled";
import {
  buildAccountScreen,
  chooseAccount,
  rowMonths,
  type AccountRecord,
  type AccountScreenData,
  type AccountTransactionRow,
} from "./accountScreenData";
import type { MonthRange, PeriodChoice } from "./period";

const report = reportFrom("/accounts");

function readAccountRecords(client: SupabaseClient): Promise<AccountRecord[]> {
  return readAllRows(
    () =>
      client
        .from("accounts")
        .select(
          "id, name, last_four, country, currency",
        ) as unknown as RowQuery<AccountRecord>,
    ["id"],
    { operation: "read-accounts" },
  );
}

/** The columns an `AccountTransactionRow` holds: the merchant key's fields too. */
const ACCOUNT_ROW_COLUMNS = `${TRANSACTION_COLUMNS}, ppd_id, ordering_party_id`;

/**
 * The account's rows in the months given, hidden ones left out, or with no
 * months, every row it has, hidden ones too.
 */
function readAccountRows(
  client: SupabaseClient,
  accountId: string,
  months: MonthRange | null,
): Promise<AccountTransactionRow[]> {
  return readAllRows(
    (options: CountOption) => {
      const query = client
        .from("transactions")
        .select(ACCOUNT_ROW_COLUMNS, options)
        .eq("account_id", accountId);
      return (
        months === null
          ? query
          : query
              .eq("hidden", false)
              .gte("posted_on", `${months.from}-01`)
              .lt("posted_on", `${addMonths(months.to, 1)}-01`)
      ) as unknown as RowQuery<AccountTransactionRow>;
    },
    ["id"],
    // Every row the account has often passes a page. A dated period seldom does.
    { ...(months === null ? LONG_READ : {}), operation: "read-account-rows" },
  );
}

/** The month of the account's first or last row, hidden rows too. */
async function readEdgeMonth(
  client: SupabaseClient,
  accountId: string,
  side: "first" | "last",
): Promise<string | null> {
  const rows = await readList<{ posted_on: string }>(
    client
      .from("transactions")
      .select("posted_on")
      .eq("account_id", accountId)
      .order("posted_on", { ascending: side === "first" })
      .limit(1),
    "read-account-months",
  );
  return rows.length === 0 ? null : rows[0].posted_on.slice(0, 7);
}

type AccountRows = {
  rows: AccountTransactionRow[];
  /** Left out when `rows` is every row, so the screen works it out. */
  span?: MonthRange | null;
};

/**
 * All Months reads every row. A dated period reads only the months it needs,
 * and the first and last months the account has rows in, all at once.
 */
async function readAccountData(
  client: SupabaseClient,
  accountId: string,
  period: PeriodChoice,
): Promise<AccountRows> {
  const months = rowMonths(period);
  if (months === null) {
    return { rows: await readAccountRows(client, accountId, null) };
  }

  const [rows, first, last] = await Promise.all([
    readAccountRows(client, accountId, months),
    readEdgeMonth(client, accountId, "first"),
    readEdgeMonth(client, accountId, "last"),
  ]);
  return {
    rows,
    span: first === null || last === null ? null : { from: first, to: last },
  };
}

/**
 * Gives null if the screen can't be built, so it never claims an account is empty.
 * The account in the address or the last-account cookie is usually the one
 * shown, so its rows are read alongside the accounts and the countries setting.
 * When another is chosen, its rows are read after. With US Only, German accounts
 * aren't offered, so a German account in the address or the last-account cookie
 * falls back to the first account, as a missing one does. A failed settings read
 * throws, as it did when the page read it first.
 */
export async function loadAccountScreen(
  accountId: string | null,
  period: PeriodChoice,
  today: string,
  countriesRead: CountriesRead,
): Promise<AccountScreenData | null> {
  return orNull(async () => {
    const countries = settle(Promise.resolve(countriesRead));
    const client = await serverClient();
    const reads = settle(
      Promise.all([
        readAccountRecords(client),
        readCategories(client),
        readReimbursementLinks(client),
        accountId === null
          ? null
          : settle(readAccountData(client, accountId, period)),
      ]),
    );
    const shown = unsettle(await countries);
    const [allAccounts, categories, links, guessed] = unsettle(await reads);
    const accounts = shownAccounts(allAccounts, shown);
    const account = chooseAccount(accounts, accountId);

    let data: AccountRows = { rows: [] };
    if (account !== null) {
      data =
        guessed !== null && account.id === accountId
          ? unsettle(guessed)
          : await readAccountData(client, account.id, period);
    }

    return buildAccountScreen({
      accounts,
      accountId,
      ...data,
      links,
      categories,
      period,
      today,
    });
  }, report);
}
