import { requireSession } from "@/features/auth/requireSession";
import { BudgetScreen } from "@/features/budget/BudgetScreen";
import { loadBudgetScreen } from "@/features/budget/loadScreens";
import { currentMonth } from "@/features/budget/months";
import { readScreenParams, viewsFor } from "@/features/budget/screenParams";
import { currentCountries } from "@/features/settings/currentCountries";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function BudgetPage({ searchParams }: PageProps) {
  await requireSession();

  const views = viewsFor(await currentCountries());
  const params = readScreenParams(
    await searchParams,
    currentMonth(new Date()),
    views,
  );

  return (
    <BudgetScreen
      key={`${params.month}:${params.view}`}
      params={params}
      views={views}
      screen={await loadBudgetScreen(params)}
    />
  );
}
