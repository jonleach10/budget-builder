import { accountId, monthsAgo, sql } from "./ownerRows.ts";
import type { Locator, Page } from "./test.ts";

/** What the savings flows share: how the screens write a date, and what the bank gave Sandbox Savings. */

/** Such as "Oct 27", with the year when it isn't this one. */
export function shown(day: string): string {
  const date = new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
  const year = day.slice(0, 4);
  return year === monthsAgo(0).slice(0, 4) ? date : `${date}, ${year}`;
}

/** The newest balance stored with Sandbox Savings' rows, and its day, as the screens show them. */
export function newestFromBank(): { amount: string; day: string } {
  const [minor, day] = sql(`
    select balance_minor || ' ' || posted_on from public.transactions
    where account_id = ${accountId("4444")} and balance_minor is not null
    order by posted_on desc limit 1`).split(" ");
  const amount = (Number(minor) / 100).toLocaleString("en-US", { minimumFractionDigits: 2 });
  return { amount: `$${amount}`, day: shown(day) };
}

/** A whole tile on the Overview: its label and figure share a box, and the hint and link are beside that. */
export function tileOf(page: Page, label: string): Locator {
  return page
    .getByRole("region", { name: "Month summary" })
    .getByText(label, { exact: true })
    .locator("../..");
}
