import type { Metadata } from "next";
import { requireSession } from "@/features/auth/requireSession";
import { copyMonthAction, saveBudgetAction } from "@/features/budget/actions";
import { loadBudgetViews } from "@/features/budget/loadScreens";
import { currentMonth } from "@/features/budget/months";
import { readMonth, readView } from "@/features/budget/screenParams";
import { BudgetViews } from "@/features/budget/ScreenViews";
import { currentCountries } from "@/features/settings/currentCountries";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export const metadata: Metadata = { title: "Budget" };

export default async function BudgetPage({ searchParams }: PageProps) {
  await requireSession();

  const raw = await searchParams;
  const month = readMonth(raw, currentMonth(new Date()));
  // The countries setting is read alongside the screen's reads, not before them.
  const { views, screens } = await loadBudgetViews(month, currentCountries());

  return (
    <BudgetViews
      month={month}
      view={readView(raw, views)}
      views={views}
      screens={screens}
      actions={{ saveBudget: saveBudgetAction, copyMonth: copyMonthAction }}
    />
  );
}
