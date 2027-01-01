import type { OverviewScreenData } from "@/features/budget/overviewScreenData";
import { SCREENS } from "./settings";

const isBuilt = (href: string | null) => href !== null && SCREENS.includes(href);

/**
 * The Overview links to screens the demo may not have yet. Their text stays, and only the
 * way there goes, so no click ends on a page that isn't there.
 */
export function withBuiltLinks(screen: OverviewScreenData | null): OverviewScreenData | null {
  if (screen?.status !== "ready") return screen;
  const { reviewHref, savings } = screen;
  return {
    ...screen,
    reviewHref: isBuilt(reviewHref) ? reviewHref : null,
    savings: { ...savings, enterHref: isBuilt(savings.enterHref) ? savings.enterHref : null },
  };
}
