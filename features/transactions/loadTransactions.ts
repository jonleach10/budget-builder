import { serverClient } from "@/features/auth/requireSession";
import {
  orNull,
  readAccounts,
  readCategories,
} from "@/features/budget/loadScreens";
import { addMonths } from "@/features/budget/months";
import { addDays } from "@/features/fx/dates";
import { readStoredTransactions } from "@/features/import/storedTransactions";
import type { Countries } from "@/features/settings/countries";
import { withShownAccounts } from "@/features/settings/shownCountries";
import {
  buildTransactionsScreen,
  type TransactionsScreenData,
} from "./transactionsScreenData";

/** The reader's dates include both ends, so this ends on the month's last day. */
export function monthRange(month: string): { from: string; to: string } {
  return {
    from: `${month}-01`,
    to: addDays(`${addMonths(month, 1)}-01`, -1),
  };
}

/** With US Only, German accounts and their rows are left out of the list and the filters. */
export async function loadTransactionsScreen(
  month: string,
  countries: Countries | null,
): Promise<TransactionsScreenData | null> {
  return orNull(async () => {
    const client = await serverClient();
    const [rows, accounts, categories] = await Promise.all([
      readStoredTransactions(client, monthRange(month)),
      readAccounts(client),
      readCategories(client),
    ]);
    return buildTransactionsScreen(
      withShownAccounts({ rows, accounts, categories }, countries),
    );
  });
}
