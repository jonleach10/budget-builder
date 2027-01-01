"use client";

import { useSearchParams } from "next/navigation";
import { readOverviewViews } from "@/features/budget/readScreens";
import { readMonth, readView } from "@/features/budget/screenParams";
import { OverviewViews } from "@/features/budget/ScreenViews";
import { paramsOf } from "@/features/transactions/transactionsParams";
import { overviewWithBuiltLinks } from "./builtLinks";
import { useDemo, useDemoScreen } from "./DemoShell";

/** The app's Overview, on the sample data. */
export function DemoOverview() {
  const params = paramsOf(useSearchParams());
  const current = useDemo().today.slice(0, 7);
  const month = readMonth(params, current);
  const shown = useDemoScreen(async (source) => {
    const { views, screens } = await readOverviewViews(source, month, current, "us-and-germany");
    return {
      month,
      views,
      screens: Object.fromEntries(views.map((view) => [view, overviewWithBuiltLinks(screens[view] ?? null)])),
    };
  }, month);
  if (shown === undefined) return null;

  // An address with no view shows the US, as in the app.
  return <OverviewViews {...shown} view={readView(params, shown.views)} />;
}
