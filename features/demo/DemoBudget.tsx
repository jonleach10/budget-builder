"use client";

import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { readBudgetViews } from "@/features/budget/readScreens";
import { readMonth, readView } from "@/features/budget/screenParams";
import { BudgetViews } from "@/features/budget/ScreenViews";
import { paramsOf } from "@/features/transactions/transactionsParams";
import { budgetActions } from "./demoActions";
import { useDemo, useDemoScreen } from "./DemoShell";

/** The app's Budget, on the sample data. */
export function DemoBudget() {
  const demo = useDemo();
  const params = paramsOf(useSearchParams());
  const month = readMonth(params, demo.today.slice(0, 7));
  const actions = useMemo(() => budgetActions(demo), [demo]);
  const shown = useDemoScreen(
    async (source) => ({ month, ...(await readBudgetViews(source, month, "us-and-germany")) }),
    month,
  );
  if (shown === undefined) return null;

  return <BudgetViews {...shown} view={readView(params, shown.views)} actions={actions} />;
}
