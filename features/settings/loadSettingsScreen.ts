import { serverClient } from "@/features/auth/requireSession";
import { reportFrom } from "@/features/monitoring/report";
import { settle, unsettle } from "@/lib/settled";
import type { CategoryRow } from "./categories";
import { loadCategories } from "./categoryStore";
import type { Countries } from "./countries";
import { currentCountries } from "./currentCountries";

const report = reportFrom("/settings");

export type SettingsScreenReads = {
  /** Null means the read failed, so the screen doesn't claim there are none. */
  categories: CategoryRow[] | null;
  countries: Countries | null;
};

/**
 * Reads the categories and the countries setting at once, one round trip. A
 * failed settings read still throws, after the categories, as it did when they
 * were read one after the other.
 */
export async function loadSettingsScreen(): Promise<SettingsScreenReads> {
  const countries = settle(Promise.resolve(currentCountries()));
  const categories = await loadCategories(await serverClient(), report);
  return { categories, countries: unsettle(await countries) };
}
