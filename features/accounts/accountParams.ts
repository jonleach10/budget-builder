import { isMonth } from "@/features/budget/budget";
import { shortcutPeriod, type PeriodChoice } from "./period";

type SearchParams = Readonly<Record<string, string | string[] | undefined>>;

/** The default period, and the one a bad or reversed period falls back to. */
export const DEFAULT_SHORTCUT = "last-3-months";

/** Holds only the ID of the account the owner looked at last. */
export const LAST_ACCOUNT_COOKIE = "last-account";

const ONE_YEAR = 60 * 60 * 24 * 365;

/** An account ID is a UUID, so anything else in the cookie is ignored. */
const ID_SHAPE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** The cookie's value if it's an account ID, so nothing else reaches a read or a link. */
function accountIdIn(value: string | null | undefined): string | null {
  return typeof value === "string" && ID_SHAPE.test(value) ? value : null;
}

function single(value: string | string[] | undefined): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

function readPeriod(params: SearchParams, today: string): PeriodChoice {
  const period = params.period;
  if (period !== undefined) {
    return single(period) === "all"
      ? { kind: "all" }
      : shortcutPeriod(DEFAULT_SHORTCUT, today);
  }

  const from = single(params.from);
  const to = single(params.to);
  if (from !== null && to !== null && isMonth(from) && isMonth(to) && from <= to) {
    return { kind: "range", from, to };
  }
  return shortcutPeriod(DEFAULT_SHORTCUT, today);
}

/**
 * The account and period the Account page shows. With no account in the address,
 * it's the last account viewed. The screen builder falls back to the first account
 * when that's missing or no longer exists.
 */
export function readAccountParams(
  params: SearchParams,
  lastAccount: string | null | undefined,
  today: string,
): { accountId: string | null; period: PeriodChoice } {
  return {
    accountId: single(params.account) ?? accountIdIn(lastAccount),
    period: readPeriod(params, today),
  };
}

export function accountHref(accountId: string, period?: PeriodChoice): string {
  const query = new URLSearchParams({ account: accountId });
  if (period?.kind === "all") query.set("period", "all");
  if (period?.kind === "range") {
    query.set("from", period.from);
    query.set("to", period.to);
  }
  return `/accounts?${query}`;
}

/** Set in the browser once a page shows the account. Every screen can read it, to link to Accounts. */
export function lastAccountCookie(accountId: string): string {
  return `${LAST_ACCOUNT_COOKIE}=${encodeURIComponent(accountId)}; path=/; max-age=${ONE_YEAR}; samesite=lax`;
}

/**
 * Expires the cookie as it was written before, for /accounts alone. Set beside
 * the new one, since on Accounts a browser would otherwise hold both for a year.
 */
export const EXPIRE_OLD_LAST_ACCOUNT_COOKIE = `${LAST_ACCOUNT_COOKIE}=; path=/accounts; max-age=0; samesite=lax`;

/**
 * The account in the browser's cookies, given as document.cookie. A browser
 * lists the longest path first, so of two the last is the new one at /, never
 * an old one at /accounts. Next's cookies() also takes the last, so a link and
 * the server agree.
 */
export function lastAccountIn(cookies: string): string | null {
  const prefix = `${LAST_ACCOUNT_COOKIE}=`;
  const pair = cookies.split("; ").findLast((cookie) => cookie.startsWith(prefix));
  return accountIdIn(pair?.slice(prefix.length));
}
