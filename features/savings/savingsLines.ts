import { shortDateAsOf } from "@/features/budget/months";
import { addDays } from "@/features/fx/dates";
import type { Countries } from "@/features/settings/countries";
import { shownAccounts, showsGermany } from "@/features/settings/shownCountries";
import { formatMoney, type Money } from "@/lib/money";
import {
  balancesAt,
  type AccountBalance,
  type SavingsData,
  type SavingsEntry,
} from "./balancesAt";
import type { NamedSavingsAccount } from "./savingsStore";

/** A balance the owner entered, as stored and as Settings shows it. */
export type SavingsEntryLine = {
  id: string;
  on: string;
  amount: Money;
  dateText: string;
  amountText: string;
};

/** A savings account on Settings. */
export type SavingsAccountLine = {
  id: string;
  name: string;
  /** Its last four digits and currency. */
  detail: string;
  currency: string;
  /** Whether its statements carry the bank's own balance, so it has one with no entry. */
  bankGives: boolean;
  /** What it holds today, and whose figure that is. Null when nobody has given one. */
  balance: { value: string; source: string } | null;
  /** Newest first. */
  entries: SavingsEntryLine[];
};

export type SavingsSectionData = { hint: string; accounts: SavingsAccountLine[] };

type NamedSavings = Pick<SavingsData, "rows" | "entries"> & {
  accounts: readonly NamedSavingsAccount[];
};

const NO_ACCOUNTS =
  "No accounts are marked as savings accounts, so there's no balance to show.";

/** US Only has Chase alone, whose files carry a balance, and its hint names no other bank. */
function hintFor(countries: Countries | null): string {
  return showsGermany(countries)
    ? "Commerzbank files have no balance, so enter one for a date. Budget Builder works out every month-end from it, before and after that date, up to the latest import."
    : "Chase files have a balance, so enter one only to correct it. The newer of the two is used, and yours if they're from the same day.";
}

function sourceText(
  { on, source }: NonNullable<AccountBalance["balance"]>,
  dateText: (on: string) => string,
): string {
  if (source === "bank") return `From the bank, ${dateText(on)}`;
  const from = `From your entry on ${dateText(source.enteredOn)}`;
  if (source.rows === 0) return from;
  if (source.rows === 1) return `${from}, plus 1 row`;
  return `${from}, plus ${source.rows.toLocaleString("en-US")} rows`;
}

function entryLine(
  { id, on, amountMinor }: SavingsEntry,
  currency: string,
  dateText: (on: string) => string,
): SavingsEntryLine {
  const amount = { minor: amountMinor, currency };
  return { id, on, amount, dateText: dateText(on), amountText: formatMoney(amount) };
}

/** The US accounts first, then by name. */
function inOrder(a: NamedSavingsAccount, b: NamedSavingsAccount): number {
  if (a.country !== b.country) return a.country === "US" ? -1 : 1;
  return a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
}

/**
 * The Savings Balances section, with only the accounts the owner's countries
 * show. `today` is the server's, in UTC. The owner's can be a day ahead of it, so
 * the newest balance is asked for a day on, or an entry for their today would be
 * worked back from.
 */
export function buildSavingsSection(
  data: NamedSavings,
  countries: Countries | null,
  today: string,
): SavingsSectionData {
  const accounts = shownAccounts(data.accounts, countries).sort(inOrder);
  if (accounts.length === 0) return { hint: NO_ACCOUNTS, accounts: [] };

  const dateText = (on: string) => shortDateAsOf(on, today);
  const newest = balancesAt({ ...data, accounts })(addDays(today, 1));
  return {
    hint: hintFor(countries),
    accounts: accounts.map(({ id, name, last_four, currency }, index) => {
      const { balance } = newest[index];
      return {
        id,
        name,
        detail: `Ending ${last_four} · ${currency}`,
        currency,
        bankGives: data.rows.some(
          ({ accountId, balanceMinor }) => accountId === id && balanceMinor !== null,
        ),
        balance: balance && {
          value: formatMoney(balance.amount),
          source: sourceText(balance, dateText),
        },
        entries: data.entries
          .filter(({ accountId }) => accountId === id)
          .sort((a, b) => (a.on > b.on ? -1 : 1))
          .map((entry) => entryLine(entry, currency, dateText)),
      };
    }),
  };
}
