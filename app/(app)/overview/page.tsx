import type { Metadata } from "next";
import { requireSession } from "@/features/auth/requireSession";
import { loadOverviewViews } from "@/features/budget/loadScreens";
import { currentMonth } from "@/features/budget/months";
import { readMonth, readView } from "@/features/budget/screenParams";
import { OverviewViews } from "@/features/budget/ScreenViews";
import { currentCountries } from "@/features/settings/currentCountries";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export const metadata: Metadata = { title: "Overview" };

export default async function OverviewPage({ searchParams }: PageProps) {
  await requireSession();

  const current = currentMonth(new Date());
  const raw = await searchParams;
  const month = readMonth(raw, current);
  // The countries setting is read alongside the screen's reads, not before them.
  const { views, screens } = await loadOverviewViews(
    month,
    current,
    currentCountries(),
  );

  return (
    <OverviewViews
      month={month}
      view={readView(raw, views)}
      views={views}
      screens={screens}
    />
  );
}
