import type { Metadata } from "next";
import { requireSession } from "@/features/auth/requireSession";
import { currentMonth } from "@/features/budget/months";
import { readMonth } from "@/features/budget/screenParams";
import { currentCountries } from "@/features/settings/currentCountries";
import { loadTransactionsScreen } from "@/features/transactions/loadTransactions";
import { ROW_SERVER_ACTIONS } from "@/features/transactions/rowServerActions";
import { TransactionsScreen } from "@/features/transactions/TransactionsScreen";
import { addRowsToTripAction, loadRowsForTripAction } from "@/features/trips/bulkTripActions";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export const metadata: Metadata = { title: "Transactions" };

export default async function TransactionsPage({ searchParams }: PageProps) {
  await requireSession();

  const month = readMonth(await searchParams, currentMonth(new Date()));

  return (
    <TransactionsScreen
      month={month}
      // The countries setting is read alongside the month's rows, not before them.
      screen={await loadTransactionsScreen(month, currentCountries())}
      actions={{
        rows: ROW_SERVER_ACTIONS,
        trips: { loadRowsForTrip: loadRowsForTripAction, addRowsToTrip: addRowsToTripAction },
      }}
    />
  );
}
