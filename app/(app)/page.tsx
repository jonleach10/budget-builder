import { requireSession } from "@/features/auth/requireSession";
import { loadOverviewScreen } from "@/features/budget/loadScreens";
import { currentMonth } from "@/features/budget/months";
import { OverviewScreen } from "@/features/budget/OverviewScreen";
import { readScreenParams, viewsFor } from "@/features/budget/screenParams";
import { currentCountries } from "@/features/settings/currentCountries";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function OverviewPage({ searchParams }: PageProps) {
  await requireSession();

  const countries = await currentCountries();
  const views = viewsFor(countries);
  const current = currentMonth(new Date());
  const params = readScreenParams(await searchParams, current, views);

  return (
    <OverviewScreen
      params={params}
      views={views}
      screen={await loadOverviewScreen(params, current, countries)}
    />
  );
}
