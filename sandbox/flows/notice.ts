import type { Locator, Page } from "@playwright/test";

/**
 * The screen's own message, at its top. It's looked for inside the page, because
 * Next's dev badge is a status too while it renders. Settings has a second message
 * in Savings Balances, which says what happened to a balance, so that's left out.
 */
export const pageNotice = (page: Page): Locator =>
  page
    .getByRole("main")
    .getByRole("status")
    .and(page.locator(':not([aria-label="Savings Balances"] *)'));
