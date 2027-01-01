"use client";

import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { readMonth } from "@/features/budget/screenParams";
import { readTransactionsScreen } from "@/features/transactions/readTransactions";
import { TransactionsScreen } from "@/features/transactions/TransactionsScreen";
import { paramsOf } from "@/features/transactions/transactionsParams";
import { FormReaderProvider } from "@/hooks/use-form-reader";
import { formReader, rowActions, tripActions } from "./demoActions";
import { useDemo, useDemoScreen } from "./DemoShell";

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
      <TransactionsScreen {...shown} actions={actions} />
    </FormReaderProvider>
  );
}
