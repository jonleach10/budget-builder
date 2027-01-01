import { lastDayOf, shortDateAsOf } from "@/features/budget/months";
import type { ScreenParams } from "@/features/budget/screenParams";
import { accountsInView } from "./netChange";
import type { NamedSavingsData } from "./savingsChart";

/**
 * Says which of the view's savings accounts have no row on or after the month's last
 * day, and how far their rows go, so the month's net change doesn't read as final.
 * Nobody can tell a quiet account from one whose statement isn't imported, so it only
 * says what's there. Null when every account's rows go that far.
 */
export function newestRowsText(
  { month, view }: ScreenParams,
  current: string,
  { accounts, rows }: NamedSavingsData,
): string | null {
  const newest = new Map<string, string>();
  for (const { accountId, postedOn } of rows) {
    if (postedOn > (newest.get(accountId) ?? "")) newest.set(accountId, postedOn);
  }

  const lastDay = lastDayOf(month);
  const sentences = accountsInView(accounts, view).flatMap(({ id, name }) => {
    const on = newest.get(id);
    if (on === undefined) return [`${name} has no rows yet.`];
    return on < lastDay ? [`${name} has no rows after ${shortDateAsOf(on, current)}.`] : [];
  });
  return sentences.length === 0 ? null : sentences.join(" ");
}
