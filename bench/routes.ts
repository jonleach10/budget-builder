/**
 * Every screen the benchmark loads, with the element that means its main
 * content is on screen. Each ready selector is something only that screen
 * draws, and it's checked for being visible, not only present, since several
 * screens keep a phone layout in the page, hidden.
 */

export type BenchRoute = {
  /** A file-name-safe name, such as budget-us. */
  name: string;
  path: string;
  /** CSS for the main content. Content is ready when any match is visible. */
  ready: string;
  /** Loaded signed out, with no session. */
  signedOut?: boolean;
};

export type RouteContext = {
  /** This month and last, as YYYY-MM. */
  month: string;
  lastMonth: string;
  /** Account IDs by name, as the seed names them. */
  accounts: Record<string, string>;
};

export const READY = {
  login: 'form input[type="password"]',
  overview: 'section[aria-label="Month summary"]',
  budget: '[aria-label="Budget by category"]',
  accounts: '[aria-labelledby="top-merchants"]',
  // The panel for no charges offers Import, and a short seed can have none early in a month.
  recurring: '[aria-label="Recurring summary"], main a[href="/import"]',
  transactions: '[aria-label="Transactions"]',
  // The section is in a wrapper with no size of its own, so it's what the wrapper holds.
  review: 'nav[aria-label="Review sections"] ~ div > *',
  import: '[aria-label="Choose files"]',
  rules: "main table tbody tr",
  settings: '[aria-label="Categories"]',
} as const;

export const CARD = "Sandbox Card";
export const GIROKONTO = "Sandbox Girokonto";

function accountId(context: RouteContext, name: string): string {
  const id = context.accounts[name];
  if (id === undefined) throw new Error(`The seed has no account called ${name}.`);
  return id;
}

export function benchRoutes(context: RouteContext): BenchRoute[] {
  const { month, lastMonth } = context;
  const card = accountId(context, CARD);
  const giro = accountId(context, GIROKONTO);

  return [
    { name: "login", path: "/login", ready: READY.login, signedOut: true },
    { name: "overview", path: "/", ready: READY.overview },
    { name: "budget-us", path: `/budget?month=${month}&view=us`, ready: READY.budget },
    { name: "budget-germany", path: `/budget?month=${month}&view=germany`, ready: READY.budget },
    { name: "budget-combined", path: `/budget?month=${month}&view=combined`, ready: READY.budget },
    { name: "accounts-usd-card", path: `/accounts?account=${card}`, ready: READY.accounts },
    { name: "accounts-eur-girokonto", path: `/accounts?account=${giro}`, ready: READY.accounts },
    { name: "accounts-usd-card-all-months", path: `/accounts?account=${card}&period=all`, ready: READY.accounts },
    { name: "recurring", path: "/recurring", ready: READY.recurring },
    { name: "transactions", path: `/transactions?month=${month}`, ready: READY.transactions },
    { name: "transactions-last-month", path: `/transactions?month=${lastMonth}`, ready: READY.transactions },
    { name: "review", path: "/review", ready: READY.review },
    { name: "review-no-merchant", path: "/review?section=no-merchant", ready: READY.review },
    { name: "review-transfers", path: "/review?section=transfers", ready: READY.review },
    { name: "review-duplicates", path: "/review?section=duplicates", ready: READY.review },
    { name: "import", path: "/import", ready: READY.import },
    { name: "rules", path: "/rules", ready: READY.rules },
    { name: "settings", path: "/settings", ready: READY.settings },
  ];
}

/** The sidebar's links, in its order, as the client-side navigation tour visits them. */
export const SIDEBAR = [
  { name: "overview", title: "Overview", path: "/", ready: READY.overview },
  { name: "budget", title: "Budget", path: "/budget", ready: READY.budget },
  { name: "accounts", title: "Accounts", path: "/accounts", ready: READY.accounts },
  { name: "recurring", title: "Recurring", path: "/recurring", ready: READY.recurring },
  { name: "transactions", title: "Transactions", path: "/transactions", ready: READY.transactions },
  { name: "review", title: "Review Inbox", path: "/review", ready: READY.review },
  { name: "import", title: "Import", path: "/import", ready: READY.import },
  { name: "rules", title: "Rules", path: "/rules", ready: READY.rules },
  { name: "settings", title: "Settings", path: "/settings", ready: READY.settings },
] as const;

/** YYYY-MM for the month `offset` months from the one `today` is in, in UTC as the app reads it. */
export function monthFrom(today: Date, offset: number): string {
  const start = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + offset, 1));
  return start.toISOString().slice(0, 7);
}
