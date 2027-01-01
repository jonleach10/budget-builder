import type { BudgetScreenData } from "@/features/budget/budgetScreenData";
import type { OverviewScreenData } from "@/features/budget/overviewScreenData";
import { SCREENS } from "./settings";

/**
 * The app's screens link to others that the demo may not have yet. Their text stays, and
 * only the way there goes, so no click ends on a page that isn't there.
 */
const builtOrNone = (href: string | null) => (href !== null && SCREENS.includes(href) ? href : null);

export function overviewWithBuiltLinks(screen: OverviewScreenData | null): OverviewScreenData | null {
  if (screen?.status !== "ready") return screen;
  const { reviewHref, savings } = screen;
  return {
    ...screen,
    reviewHref: builtOrNone(reviewHref),
    savings: { ...savings, enterHref: builtOrNone(savings.enterHref) },
  };
}

export function budgetWithBuiltLinks(screen: BudgetScreenData | null): BudgetScreenData | null {
  return screen?.status === "ready"
    ? { ...screen, reviewHref: builtOrNone(screen.reviewHref) }
    : screen;
}
