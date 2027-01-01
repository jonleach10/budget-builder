import type { Metadata } from "next";
import { requireSession } from "@/features/auth/requireSession";
import { readView } from "@/features/budget/screenParams";
import { loadRecurring } from "@/features/recurring/loadRecurring";
import { RecurringViews } from "@/features/recurring/RecurringScreen";
import { currentCountries } from "@/features/settings/currentCountries";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export const metadata: Metadata = { title: "Recurring" };

export default async function RecurringPage({ searchParams }: PageProps) {
  await requireSession();

  const raw = await searchParams;
  const today = new Date().toISOString().slice(0, 10);
  // The countries setting is read alongside the rows, not before them.
  const page = await loadRecurring(today, currentCountries());

  return <RecurringViews view={readView(raw, page.views)} page={page} />;
}
