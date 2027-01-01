import { serverClient } from "@/features/auth/requireSession";
import type { CountriesRead } from "@/features/budget/readScreens";
import { reportFrom } from "@/features/monitoring/report";
import type { DataSource } from "@/lib/dataSource";
import { readTransactionsScreen } from "./readTransactions";
import type { TransactionsScreenData } from "./transactionsScreenData";

const TRANSACTIONS: DataSource = {
  connect: serverClient,
  report: reportFrom("/transactions"),
};

/** Transactions for its page, read as the logged-in user. */
export function loadTransactionsScreen(
  month: string,
  countriesRead: CountriesRead,
): Promise<TransactionsScreenData | null> {
  return readTransactionsScreen(TRANSACTIONS, month, countriesRead);
}
