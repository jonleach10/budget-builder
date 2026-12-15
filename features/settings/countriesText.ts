import type { Countries } from "./countries";
import { showsGermany } from "./shownCountries";

export type CountryChoice = { value: Countries; label: string; hint: string };

/** The two choices, on the setup step and on Settings. */
export const COUNTRY_CHOICES: readonly CountryChoice[] = [
  {
    value: "us-only",
    label: "US Only",
    hint: "Chase accounts and one budget in USD.",
  },
  {
    value: "us-and-germany",
    label: "US and Germany",
    hint: "Chase and Commerzbank accounts, a budget in USD and one in EUR, and a Combined view in USD.",
  },
];

function choiceFor(countries: Countries): CountryChoice {
  return COUNTRY_CHOICES.find(({ value }) => value === countries) as CountryChoice;
}

export function settingsSubtitle(countries: Countries | null): string {
  return showsGermany(countries)
    ? "Categories are shared by the US and Germany budgets."
    : "Categories group spending in the US budget.";
}

export function baseCurrencyText(countries: Countries | null): string {
  return showsGermany(countries)
    ? "Combined views and stored conversions use this currency."
    : "Every budget and amount uses this currency.";
}

/** The Countries card's switch: the button, its confirm step and the notice after. */
export type CountriesSwitch = {
  current: CountryChoice;
  target: Countries;
  button: string;
  title: string;
  text: string;
  confirm: string;
  done: string;
};

export function countriesSwitch(countries: Countries): CountriesSwitch {
  const target: Countries = countries === "us-only" ? "us-and-germany" : "us-only";
  const { label } = choiceFor(target);
  return {
    current: choiceFor(countries),
    target,
    button: `Switch to ${label}...`,
    title: `Switch to ${label}`,
    text:
      target === "us-only"
        ? "Every screen hides the Germany budget, the Combined view, and Commerzbank accounts with their rows. Nothing is deleted, and switching back shows them all again."
        : "Every screen shows the Germany budget in EUR, the Combined view in USD, and any Commerzbank accounts with their rows. Nothing was deleted while they were hidden.",
    confirm: `Switch to ${label}`,
    done: `Switched to ${label}.`,
  };
}
