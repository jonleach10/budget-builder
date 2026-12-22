import type { Metadata } from "next";
import { requireSession } from "@/features/auth/requireSession";
import { currentMonth } from "@/features/budget/months";
import { loadReviewInbox } from "@/features/review/loadReviewInbox";
import { ReviewScreen } from "@/features/review/ReviewScreen";
import { readReviewSection } from "@/features/review/sections";
import { currentCountries } from "@/features/settings/currentCountries";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export const metadata: Metadata = { title: "Review Inbox" };

export default async function ReviewPage({ searchParams }: PageProps) {
  await requireSession();

  return (
    <ReviewScreen
      inbox={await loadReviewInbox(
        currentMonth(new Date()),
        currentCountries(),
      )}
      section={readReviewSection(await searchParams)}
    />
  );
}
