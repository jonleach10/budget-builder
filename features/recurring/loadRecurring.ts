import type { SupabaseClient } from "@supabase/supabase-js";
import type { AccountRecord } from "@/features/accounts/accountScreenData";
import { serverClient } from "@/features/auth/requireSession";
import {
  orNull,
  readCategories,
  readList,
  type CountriesRead,
} from "@/features/budget/loadScreens";
import { viewsFor, type BudgetView } from "@/features/budget/screenParams";
import { addDays } from "@/features/fx/dates";
import { reportFrom } from "@/features/monitoring/report";
import { shownAccounts } from "@/features/settings/shownCountries";
import {
  PAGE_CONCURRENCY,
  readAllRows,
  type CountOption,
  type RowQuery,
} from "@/lib/readAllRows";
import { settle, unsettle } from "@/lib/settled";
import { READ_DAYS, type RecurringRow } from "./detectRecurring";
import { buildRecurringScreens, type RecurringViewData } from "./recurringScreenData";

const report = reportFrom("/recurring");

/** The columns a `RecurringRow` holds. A split row is one charge, so its parts aren't read. */
const ROW_COLUMNS =
  "id, account_id, posted_on, amount_minor, currency, description, note, " +
  "base_amount_minor, base_currency, type, category_id, hidden, ppd_id, " +
  "ordering_party_id, possible_duplicate";

function readAccountRecords(client: SupabaseClient): Promise<AccountRecord[]> {
  return readList(
    client.from("accounts").select("id, name, last_four, country, currency"),
    "read-accounts",
  );
}

/**
 * Every row since the date, hidden ones too, because they show how far an account's
 * statements reach. About three years of rows take several pages, so as many as may be
 * are asked for at once: up to 4,999 rows take one round trip.
 */
function readRowsSince(client: SupabaseClient, since: string): Promise<RecurringRow[]> {
  return readAllRows(
    (options: CountOption) =>
      client
        .from("transactions")
        .select(ROW_COLUMNS, options)
        .gte("posted_on", since) as unknown as RowQuery<RecurringRow>,
    ["id"],
    { firstWave: 1 + PAGE_CONCURRENCY, operation: "read-recurring-rows" },
  );
}

async function readRecurring(today: string) {
  const client = await serverClient();
  const [accounts, categories, rows] = await Promise.all([
    readAccountRecords(client),
    readCategories(client),
    readRowsSince(client, addDays(today, -READ_DAYS)),
  ]);
  return { accounts, categories, rows };
}

export type RecurringPage = {
  /** The views the owner's countries have. */
  views: readonly BudgetView[];
  /** Null if a read fails, which is reported, so it never says that nothing was found. */
  screens: RecurringViewData[] | null;
};

/**
 * The countries setting is read beside the rows, in one round trip, and a failed settings
 * read throws, as on every screen. With US Only, German accounts and their rows are left
 * out before anything is worked out from them.
 */
export async function loadRecurring(
  today: string,
  countriesRead: CountriesRead,
): Promise<RecurringPage> {
  const countriesDone = settle(Promise.resolve(countriesRead));
  const readsDone = settle(orNull(() => readRecurring(today), report));
  const countries = unsettle(await countriesDone);
  const reads = unsettle(await readsDone);
  const views = viewsFor(countries);
  if (reads === null) return { views, screens: null };

  const accounts = shownAccounts(reads.accounts, countries);
  const shownIds = new Set(accounts.map(({ id }) => id));
  const rows = reads.rows.filter(({ account_id }) => shownIds.has(account_id));
  const { categories } = reads;
  return {
    views,
    screens: await orNull(
      async () => buildRecurringScreens({ rows, accounts, categories, today }, views),
      report,
    ),
  };
}
