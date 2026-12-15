import type { Country } from "@/features/budget/budget";
import type { Countries } from "./countries";

/**
 * The countries whose accounts, rows and budgets the screens show. US Only hides
 * Germany and deletes nothing, so choosing US and Germany again shows it all.
 * Null is an owner who hasn't chosen: the layout sends them to setup before any
 * screen shows, so it reads as the app did before the setting.
 */
export function shownCountries(countries: Countries | null): readonly Country[] {
  return countries === "us-only" ? ["US"] : ["US", "DE"];
}

export function showsGermany(countries: Countries | null): boolean {
  return shownCountries(countries).includes("DE");
}

export function shownAccounts<Account extends { country: Country }>(
  accounts: readonly Account[],
  countries: Countries | null,
): Account[] {
  const shown = shownCountries(countries);
  return accounts.filter(({ country }) => shown.includes(country));
}

/**
 * A screen's source with only the shown accounts and the rows on them. A row on
 * a hidden account is left out here, before anything is worked out from it.
 */
export function withShownAccounts<
  Source extends {
    accounts: readonly { id: string; country: Country }[];
    rows: readonly { accountId: string }[];
  },
>(source: Source, countries: Countries | null): Source {
  const accounts = shownAccounts(source.accounts, countries);
  const ids = new Set(accounts.map(({ id }) => id));
  return {
    ...source,
    accounts,
    rows: source.rows.filter(({ accountId }) => ids.has(accountId)),
  };
}
