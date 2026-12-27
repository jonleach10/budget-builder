/** Every page's route. A test checks it against the pages in app/. */
export const ROUTES = [
  "/",
  // Any other address. The pattern, never what someone typed.
  "/[...path]",
  "/accounts",
  "/budget",
  "/import",
  "/login",
  "/login/mfa",
  "/login/mfa/setup",
  "/login/unavailable",
  "/recurring",
  "/review",
  "/rules",
  "/settings",
  "/setup",
  "/setup/accounts",
  "/test-error",
  "/transactions",
  "/trips",
  "/trips/[id]",
] as const;

export type Route = (typeof ROUTES)[number];

/** Stands in for any route or file that isn't one of the app's own. */
export const OTHER = "other";

/** The route if it's on the list, so an address can't reach a report. */
export function knownRoute(route: unknown): string {
  return ROUTES.find((known) => known === route) ?? OTHER;
}

/** The route of an address in the browser. A trip's holds its ID, which a report never does. */
export function routeOfAddress(pathname: string): string {
  return knownRoute(pathname.replace(/^\/trips\/[^/]+$/, "/trips/[id]"));
}

/**
 * The route of a page as Next names it when it crashes: by its file, such as
 * /(app)/budget/page, or by its address.
 */
export function routeOfPage(page: unknown): string {
  if (typeof page !== "string") return OTHER;
  return knownRoute(page.replace(/\/\([^)]+\)/g, "").replace(/\/page$/, "") || "/");
}
