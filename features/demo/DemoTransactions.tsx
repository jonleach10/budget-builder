"use client";

import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { monthName } from "@/features/budget/months";
import { readMonth } from "@/features/budget/screenParams";
import { readTransactionsScreen } from "@/features/transactions/readTransactions";
import { TransactionsScreen } from "@/features/transactions/TransactionsScreen";
import { paramsOf, transactionsHref } from "@/features/transactions/transactionsParams";
import { FormReaderProvider } from "@/hooks/use-form-reader";
import { formReader, rowActions, tripActions } from "./demoActions";
import { useDemo, useDemoScreen } from "./DemoShell";
import { monthsUpTo } from "./household";

/** The app's Transactions, on the sample data. */
export function DemoTransactions() {
  const demo = useDemo();
  const month = readMonth(paramsOf(useSearchParams()), demo.today.slice(0, 7));
  const actions = useMemo(() => ({ rows: rowActions(demo), trips: tripActions(demo) }), [demo]);
  const reader = useMemo(() => formReader(demo), [demo]);
  const shown = useDemoScreen(
    async (source) => ({ month, screen: await readTransactionsScreen(source, month, "us-and-germany") }),
    month,
  );
  if (shown === undefined) return null;

  return (
    <FormReaderProvider value={reader}>
      <TransactionsScreen {...shown} actions={actions} emptyMonth={whereRowsAre(demo.today)} />
    </FormReaderProvider>
  );
}

/** For a month outside the sample data, which a visitor has no statement for. */
function whereRowsAre(today: string) {
  const months = monthsUpTo(today);
  const newest = months[months.length - 1];
  return {
    text: `The sample data goes from ${monthName(months[0])} to ${monthName(newest)}.`,
    href: transactionsHref(newest),
    label: `Go to ${monthName(newest)}`,
  };
}
