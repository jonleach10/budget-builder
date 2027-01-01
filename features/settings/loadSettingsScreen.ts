import { serverClient } from "@/features/auth/requireSession";
import { orNull } from "@/features/budget/readScreens";
import { reportFrom } from "@/features/monitoring/report";
import { buildSavingsSection, type SavingsSectionData } from "@/features/savings/savingsLines";
import { readSavings, readSavingsAccounts } from "@/features/savings/savingsStore";
import { settle, unsettle } from "@/lib/settled";
import type { CategoryRow } from "./categories";
import { loadCategories } from "./categoryStore";
import type { Countries } from "./countries";
import { currentCountries } from "./currentCountries";

const report = reportFrom("/settings");

export type SettingsScreenReads = {
  /** Null means the read failed, so the screen doesn't claim there are none. */
  categories: CategoryRow[] | null;
  /** The same for the savings balances. The rest of the screen shows without them. */
  savings: SavingsSectionData | null;
  countries: Countries | null;
};

/**
 * Reads the categories, the savings balances and the countries setting at once,
 * one round trip. A failed settings read still throws, after the others, as it did
 * when they were read one after the other. `today` is YYYY-MM-DD, in UTC.
 */
export async function loadSettingsScreen(today: string): Promise<SettingsScreenReads> {
  const countriesRead = settle(Promise.resolve(currentCountries()));
  const client = await serverClient();
  const [categories, stored] = await Promise.all([
    loadCategories(client, report),
    orNull(async () => {
      const [accounts, savings] = await Promise.all([
        readSavingsAccounts(client),
        readSavings(client),
      ]);
      return { accounts, ...savings };
    }, report),
  ]);

  const countries = unsettle(await countriesRead);
  const savings =
    stored === null
      ? null
      : await orNull(async () => buildSavingsSection(stored, countries, today), report);
  return { categories, savings, countries };
}
