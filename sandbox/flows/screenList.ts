import { SECOND_USER, SETUP_USER } from "../users.ts";

/**
 * Every screen the accessibility scan covers. A new screen gets one line, in the
 * first group here that fits it. screenList.test.ts fails while a route has none.
 */

/** Opened by address, logged in. screens.spec.ts loads each of these too. */
export const SCREENS = [
  ["Overview", "/"],
  ["Budget", "/budget"],
  ["Trips", "/trips"],
  ["Accounts", "/accounts"],
  ["Recurring", "/recurring"],
  ["Transactions", "/transactions"],
  ["Review Inbox", "/review"],
  ["Review Inbox, No Merchant", "/review?section=no-merchant"],
  ["Review Inbox, Possible Transfers", "/review?section=transfers"],
  ["Review Inbox, Possible Duplicates", "/review?section=duplicates"],
  ["Review Inbox, Reimbursements", "/review?section=reimbursements"],
  ["Import", "/import"],
  ["Rules", "/rules"],
  ["Settings", "/settings"],
] as const;

/** Opened by address, logged in, and answered with an error on purpose. The file is the page that shows. */
export const ERROR_SCREENS = [
  ["Page Not Found", "/no-such-page", "app/(app)/not-found.tsx"],
  ["Test Error", "/test-error", "app/(app)/error.tsx"],
] as const;

/** Opened by address, logged out. */
export const LOGGED_OUT_SCREENS = [["Log In", "/login"]] as const;

/** Where a log in with only this user's password stops. */
export const HALF_LOGGED_IN_SCREENS = [
  ["Enter Code", "/login/mfa", SECOND_USER],
  ["Set Up Authenticator", "/login/mfa/setup", SETUP_USER],
] as const;

/**
 * Screens an address alone can't open, or opens empty. The flow named here scans each one while
 * it's open, with `expectAccessible`, so nothing is set up twice. A page for a crash
 * has no route, and the demo is a site of its own, so their files stand in for one.
 */
export const SCREENS_IN_FLOWS = [
  ["Choose Your Countries", "/setup", "countriesSetup.spec.ts"],
  ["Add Your Accounts", "/setup/accounts", "countriesSetup.spec.ts"],
  ["Login Unavailable", "/login/unavailable", "authOutage.spec.ts"],
  ["Trips, With a Trip", "/trips", "accessibility.spec.ts"],
  ["Trip", "/trips/[id]", "accessibility.spec.ts"],
  ["Recurring, With Charges", "/recurring", "recurring.spec.ts"],
  ["App Error", "app/error.tsx", "errorPages.spec.ts"],
  ["Global Error", "app/global-error.tsx", "errorPages.spec.ts"],
  ["Demo Overview", "demo/app/page.tsx", "demo.spec.ts"],
  ["Demo Budget", "demo/app/budget/page.tsx", "demo.spec.ts"],
  ["Demo Transactions", "demo/app/transactions/page.tsx", "demo.spec.ts"],
  ["Demo Import", "demo/app/import/page.tsx", "demo.spec.ts"],
  ["Demo Review Inbox", "demo/app/review/page.tsx", "demo.spec.ts"],
  ["Demo Review Inbox, Possible Transfers", "demo/app/review/page.tsx", "demo.spec.ts"],
] as const;

export type ScreenName =
  | (typeof SCREENS)[number][0]
  | (typeof ERROR_SCREENS)[number][0]
  | (typeof LOGGED_OUT_SCREENS)[number][0]
  | (typeof HALF_LOGGED_IN_SCREENS)[number][0]
  | (typeof SCREENS_IN_FLOWS)[number][0];
