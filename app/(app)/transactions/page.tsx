import type { Metadata } from "next";
import { requireSession } from "@/features/auth/requireSession";
import { currentMonth } from "@/features/budget/months";
import { readMonth } from "@/features/budget/screenParams";
import { currentCountries } from "@/features/settings/currentCountries";
import { loadTransactionsScreen } from "@/features/transactions/loadTransactions";
import { TransactionsScreen } from "@/features/transactions/TransactionsScreen";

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
    />
  );
}
