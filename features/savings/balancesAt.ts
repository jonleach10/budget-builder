import type { Country } from "@/features/budget/budget";
import { sumMinor, type Money } from "@/lib/money";

type SavingsAccount = { id: string; country: Country; currency: string };

/** A row on a savings account, hidden and split ones included, in its account's currency. */
export type SavingsRow = {
  accountId: string;
  postedOn: string;
  amountMinor: number;
  /** The bank's running balance after the row, or null when it gave none. */
  balanceMinor: number | null;
};

export type SavingsData = {
  accounts: readonly SavingsAccount[];
  rows: readonly SavingsRow[];
};

/** What an account held at the end of the day `on`, and who says so. */
type SavingsBalance = { amount: Money; on: string; source: "bank" };

export type AccountBalance = {
  account: SavingsAccount;
  /** Null when nothing on or before the date gives one. */
  balance: SavingsBalance | null;
};

/** What a row did to the balance: where it stood before, and where it stood after. */
type Step = { from: number; to: number };

/** Whether every step meets another, so together they're one run of rows with none missing. */
function isJoined(steps: readonly Step[]): boolean {
  const reached = new Set([steps[0].from]);
  let before = 0;
  while (reached.size > before) {
    before = reached.size;
    for (const { from, to } of steps) {
      if (reached.has(from) || reached.has(to)) reached.add(from).add(to);
    }
  }
  return steps.every(({ from }) => reached.has(from));
}

/**
 * The balances a day could have ended on, whatever order its rows were in. A run
 * of rows ends on the balance it reached once more than it left, so one chain
 * gives one. A round trip leaves every balance as often as it reached it, so it
 * could have ended on any of them. Rows that aren't one run give none.
 */
function possibleEnds(steps: readonly Step[]): number[] {
  if (!isJoined(steps)) return [];

  const surplus = new Map<number, number>();
  for (const { from, to } of steps) {
    surplus.set(to, (surplus.get(to) ?? 0) + 1);
    surplus.set(from, (surplus.get(from) ?? 0) - 1);
  }
  const ends = [...surplus].filter(([, times]) => times > 0);
  if (ends.length === 0) return [...surplus.keys()];
  return ends.length === 1 && ends[0][1] === 1 ? [ends[0][0]] : [];
}

/**
 * Whether two rows left the same balance by the same amount. The import tells equal
 * rows apart by counting them from the newest. So when a second equal transfer comes
 * after a statement was imported, the next one stores the first transfer again in the
 * second one's place, and the day's last balance isn't stored at all.
 */
function hasRepeat(steps: readonly Step[]): boolean {
  return new Set(steps.map(({ from, to }) => `${from} ${to}`)).size < steps.length;
}

/**
 * The balance at the end of one day, or null when its rows can't say. Stored
 * rows don't keep the statement's order, so it comes from their amounts and
 * balances. A round trip ends where the day began, which only the day before knows.
 */
function endOfDay(rows: readonly SavingsRow[], beganAt: number | null): number | null {
  const steps = rows.flatMap(({ amountMinor, balanceMinor }): Step[] =>
    balanceMinor === null
      ? []
      : [{ from: sumMinor([balanceMinor, -amountMinor]), to: balanceMinor }],
  );
  // A row with no balance could have come last.
  if (steps.length < rows.length || hasRepeat(steps)) return null;

  const ends = possibleEnds(steps);
  if (ends.length === 1) return ends[0];
  return beganAt !== null && ends.includes(beganAt) ? beganAt : null;
}

function byDay(rows: readonly SavingsRow[]): [day: string, rows: SavingsRow[]][] {
  const days = new Map<string, SavingsRow[]>();
  for (const row of rows) {
    const day = days.get(row.postedOn) ?? [];
    day.push(row);
    days.set(row.postedOn, day);
  }
  return [...days].sort(([a], [b]) => (a < b ? -1 : 1));
}

/** The newest day whose end is certain. A guess is never shown in its place. */
function bankBalance(rows: readonly SavingsRow[], currency: string): SavingsBalance | null {
  let newest: SavingsBalance | null = null;
  let end: number | null = null;
  for (const [on, day] of byDay(rows)) {
    end = endOfDay(day, end);
    if (end !== null) newest = { amount: { minor: end, currency }, on, source: "bank" };
  }
  return newest;
}

/**
 * Each savings account's balance at the end of a date, in the accounts' order.
 * Rows after the date are ignored, and every row up to it counts, whatever its
 * type or category.
 */
export function balancesAt({ accounts, rows }: SavingsData, date: string): AccountBalance[] {
  return accounts.map((account) => ({
    account,
    balance: bankBalance(
      rows.filter(({ accountId, postedOn }) => accountId === account.id && postedOn <= date),
      account.currency,
    ),
  }));
}
