import type { Countries } from "@/features/settings/countries";
import { showsGermany } from "@/features/settings/shownCountries";
import { isMonth, type Country } from "./budget";

export const VIEWS = ["us", "germany", "combined"] as const;

export type BudgetView = (typeof VIEWS)[number];

const US_ONLY: readonly BudgetView[] = ["us"];

/** US Only has one view, so its screens have no view switcher. */
export function viewsFor(countries: Countries | null): readonly BudgetView[] {
  return showsGermany(countries) ? VIEWS : US_ONLY;
}

export const VIEW_LABELS: Record<BudgetView, string> = {
  us: "US",
  germany: "Germany",
  combined: "Combined",
};

/** The country a view edits. Combined has none, so it's read-only. */
export function countryOf(view: BudgetView): Country | null {
  if (view === "combined") return null;
  return view === "us" ? "US" : "DE";
}

export type ScreenParams = { month: string; view: BudgetView };

export type RawParams = Readonly<Record<string, string | string[] | undefined>>;

/** A bad or repeated month falls back to the current month. */
export function readMonth(raw: RawParams, current: string): string {
  const { month } = raw;
  return typeof month === "string" && isMonth(month) ? month : current;
}

/**
 * A bad or repeated view falls back to US, and so does a view the owner's
 * countries don't have, such as Germany with US Only.
 */
export function readView(raw: RawParams, views: readonly BudgetView[]): BudgetView {
  return views.find((option) => option === raw.view) ?? "us";
}

export function readScreenParams(
  raw: RawParams,
  current: string,
  views: readonly BudgetView[],
): ScreenParams {
  return { month: readMonth(raw, current), view: readView(raw, views) };
}

export function screenHref(path: string, params: ScreenParams): string {
  const query = new URLSearchParams({
    month: params.month,
    view: params.view,
  });
  return `${path}?${query}`;
}
