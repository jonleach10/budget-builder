import { countryOf, type BudgetView } from "@/features/budget/screenParams";
import { sumMinor } from "@/lib/money";
import type { SavingsData } from "./balancesAt";

/** The savings accounts a view covers. */
export function accountsInView<Account extends SavingsData["accounts"][number]>(
  accounts: readonly Account[],
  view: BudgetView,
): Account[] {
  const country = countryOf(view);
  return accounts.filter((account) => country === null || account.country === country);
}

/**
 * What the view's savings accounts gained in each month, less what left them, in
 * the view's currency. Combined adds each row's own USD amount, locked at import.
 *
 * Every row on the accounts counts once, as the bank booked it, whatever its type,
 * hidden and split ones included, because the balance moved. So a move from
 * checking counts here, on the savings side, and its other side is a Transfer,
 * which no total counts. A move between two savings accounts comes to nothing.
 */
export function netChangeByMonth(
  { accounts, rows }: SavingsData,
  view: BudgetView,
): (month: string) => number {
  const ids = new Set(accountsInView(accounts, view).map(({ id }) => id));
  const amounts = new Map<string, number[]>();
  for (const { accountId, postedOn, amountMinor, baseMinor } of rows) {
    if (!ids.has(accountId)) continue;
    const month = postedOn.slice(0, 7);
    const inMonth = amounts.get(month) ?? [];
    inMonth.push(view === "combined" ? baseMinor : amountMinor);
    amounts.set(month, inMonth);
  }
  return (month) => sumMinor(amounts.get(month) ?? []);
}
