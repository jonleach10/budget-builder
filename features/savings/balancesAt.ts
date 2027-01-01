import type { Country } from "@/features/budget/budget";
import { sumMinor, type Money } from "@/lib/money";

type SavingsAccount = { id: string; country: Country; currency: string };

/** A row on a savings account, hidden and split ones included, in its account's currency. */
export type SavingsRow = {
  accountId: string;
  postedOn: string;
  amountMinor: number;
  /** The USD amount locked at import, which Combined adds up. */
  baseMinor: number;
  /** The bank's running balance after the row, or null when it gave none. */
  balanceMinor: number | null;
};

/** What the owner says an account held at the end of a day, in the account's currency. One a day at most. */
export type SavingsEntry = {
  id: string;
  accountId: string;
  on: string;
  amountMinor: number;
};

export type SavingsData = {
  accounts: readonly SavingsAccount[];
  rows: readonly SavingsRow[];
  entries: readonly SavingsEntry[];
};

/**
 * Whose figure a balance is: the bank's own, or one worked out from an entry and
 * the rows between its day and the date asked for.
 */
type BalanceSource = "bank" | { enteredOn: string; rows: number };

type SavingsBalance = {
  amount: Money;
  /** The newest day, up to the date asked for, that the balance knows of. */
  on: string;
  source: BalanceSource;
};

export type AccountBalance = {
  account: SavingsAccount;
  /** Null when neither the bank nor an entry gives one. */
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

/** A day with rows, and what's known by its end. */
type Day = {
  on: string;
  /** What every row up to the day's end adds up to, and how many there are. */
  sum: number;
  count: number;
  /** The newest day up to this one whose end the bank's balances settle. A guess is never kept. */
  bank: { on: string; minor: number } | null;
};

function daysOf(rows: readonly SavingsRow[]): Day[] {
  const days: Day[] = [];
  let sum = 0;
  let count = 0;
  let end: number | null = null;
  let bank: Day["bank"] = null;
  for (const [on, day] of byDay(rows)) {
    sum = sumMinor([sum, ...day.map(({ amountMinor }) => amountMinor)]);
    count += day.length;
    end = endOfDay(day, end);
    if (end !== null) bank = { on, minor: end };
    days.push({ on, sum, count, bank });
  }
  return days;
}

/** The last item on or before a date, of some sorted oldest first. */
function lastUpTo<Item extends { on: string }>(items: readonly Item[], date: string): Item | null {
  let low = 0;
  let high = items.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (items[middle].on <= date) low = middle + 1;
    else high = middle;
  }
  return low === 0 ? null : items[low - 1];
}

type History = {
  days: readonly Day[];
  /** Oldest first. */
  entries: readonly SavingsEntry[];
};

/**
 * The entry nearest to a date, and the newer of two as near. One from after the
 * date only counts once there's a row on or before it: earlier than that, nobody
 * knows which rows are missing between the date and the entry.
 */
function closestEntry({ days, entries }: History, date: string): SavingsEntry | null {
  const before = lastUpTo(entries, date);
  const after = entries.find(({ on }) => on > date);
  if (after === undefined || lastUpTo(days, date) === null) return before;
  if (before === null) return after;

  const at = Date.parse(date);
  return at - Date.parse(before.on) < Date.parse(after.on) - at ? before : after;
}

/**
 * The bank's own balance stands unless the owner entered one on its day or
 * later, up to the date asked for. So an entry corrects what comes after it, and
 * never a day the bank had already settled. A day the bank's rows can't settle
 * gives no balance to compare, and its rows still count from an entry.
 */
function balanceOn(history: History, currency: string, date: string): SavingsBalance | null {
  const day = lastUpTo(history.days, date);
  const entered = lastUpTo(history.entries, date);
  const bank = day?.bank ?? null;
  if (bank !== null && (entered === null || entered.on < bank.on)) {
    return { amount: { minor: bank.minor, currency }, on: bank.on, source: "bank" };
  }

  const entry = closestEntry(history, date);
  if (entry === null) return null;
  // Forward or back, it's the entry and what the rows between the two dates did.
  const entryDay = lastUpTo(history.days, entry.on);
  const minor = sumMinor([entry.amountMinor, day?.sum ?? 0, -(entryDay?.sum ?? 0)]);
  const known = [day, entered].flatMap((item) => (item === null ? [] : [item.on]));
  return {
    amount: { minor, currency },
    on: known.sort()[known.length - 1],
    source: {
      enteredOn: entry.on,
      rows: Math.abs((day?.count ?? 0) - (entryDay?.count ?? 0)),
    },
  };
}

/**
 * Works through the rows once, and gives each savings account's balance at the
 * end of any date, in the accounts' order. Asking for a second date costs a look
 * at the days, not at the rows. Every row counts, whatever its type or category.
 */
export function balancesAt({
  accounts,
  rows,
  entries,
}: SavingsData): (date: string) => AccountBalance[] {
  const histories = accounts.map((account) => ({
    account,
    days: daysOf(rows.filter(({ accountId }) => accountId === account.id)),
    entries: entries
      .filter(({ accountId }) => accountId === account.id)
      .sort((a, b) => (a.on < b.on ? -1 : 1)),
  }));
  return (date) =>
    histories.map(({ account, ...history }) => ({
      account,
      balance: balanceOn(history, account.currency, date),
    }));
}
