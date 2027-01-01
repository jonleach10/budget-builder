import { currencyFor, type Country } from "@/features/budget/budget";
import { BudgetError } from "@/features/budget/errors";
import { lastDayOf, shortDateAsOf } from "@/features/budget/months";
import { countryOf, type ScreenParams } from "@/features/budget/screenParams";
import { convertMoney } from "@/features/fx/convertMoney";
import { newestRate, type RatesByDate } from "@/features/fx/findRate";
import { formatMoney, sumMinor, type Money } from "@/lib/money";
import { balancesAt, type AccountBalance, type SavingsData } from "./balancesAt";

/** The Overview's Savings Balance, as text. */
export type SavingsTile = {
  value: string;
  /** False when `value` says why there's no figure. */
  hasBalance: boolean;
  hint: string | null;
  /** Where to enter a balance, while one is missing. */
  enterHref: string | null;
};

const ENTER_HREF = "/settings";

const NO_BALANCE: SavingsTile = {
  value: "No balance yet",
  hasBalance: false,
  hint: null,
  enterHref: ENTER_HREF,
};

type Held = { amount: Money; on: string };

/**
 * What a country's savings accounts held together, in its currency. With several,
 * it's dated by the oldest balance in it, so it never looks newer than it is.
 * Null when the country has no savings account, or when one of them has no
 * balance, because a total that leaves an account out would mislead.
 */
function heldIn(country: Country, balances: readonly AccountBalance[]): Held | null {
  const currency = currencyFor(country);
  const held: Held[] = [];
  for (const { account, balance } of balances) {
    if (account.country !== country) continue;
    if (balance === null) return null;
    if (balance.amount.currency !== currency) throw new BudgetError("entry-currency-mismatch");
    held.push(balance);
  }
  if (held.length === 0) return null;
  return {
    amount: { minor: sumMinor(held.map(({ amount }) => amount.minor)), currency },
    on: held.map(({ on }) => on).sort()[0],
  };
}

/** Germany's balance in USD, or null when no saved rate is as old as it is. */
function inUsd({ amount, on }: Held, rates: RatesByDate): Money | null {
  const rate = newestRate(rates, on);
  return rate === undefined ? null : convertMoney(amount, rate, currencyFor("US"));
}

/**
 * Both countries' balances in USD. A country that's left out is named, with why,
 * so a figure for one never reads as the whole. A German balance with no saved
 * rate is left out that way too, and the rest of the screen still shows.
 */
function combinedTile(
  us: Held | null,
  germany: Held | null,
  rates: RatesByDate,
  dateText: (on: string) => string,
): SavingsTile {
  if (germany === null) {
    if (us === null) return NO_BALANCE;
    return {
      value: formatMoney(us.amount),
      hasBalance: true,
      hint: `US only, as of ${dateText(us.on)}. Germany has no balance yet.`,
      enterHref: ENTER_HREF,
    };
  }

  const converted = inUsd(germany, rates);
  if (converted === null) {
    const noRate = `No EUR rate was found for Germany's balance from ${dateText(germany.on)}.`;
    if (us === null) return { ...NO_BALANCE, value: "No EUR rate", hint: noRate };
    return {
      value: formatMoney(us.amount),
      hasBalance: true,
      hint: `US only, as of ${dateText(us.on)}. ${noRate}`,
      enterHref: null,
    };
  }
  if (us === null) {
    return {
      value: formatMoney(converted),
      hasBalance: true,
      hint: `Germany only, as of ${dateText(germany.on)}. The US has no balance yet.`,
      enterHref: ENTER_HREF,
    };
  }
  return {
    value: formatMoney({ ...us.amount, minor: sumMinor([us.amount.minor, converted.minor]) }),
    hasBalance: true,
    hint: `US as of ${dateText(us.on)}, Germany as of ${dateText(germany.on)}`,
    enterHref: null,
  };
}

/**
 * The savings balance at the end of the selected month, which for the current
 * month is the newest one. Only Combined uses the rates.
 */
export function buildSavingsTile(
  { month, view }: ScreenParams,
  current: string,
  data: SavingsData,
  rates: RatesByDate,
): SavingsTile {
  const balances = balancesAt(data)(lastDayOf(month));
  const dateText = (on: string) => shortDateAsOf(on, current);

  const country = countryOf(view);
  if (country === null) {
    return combinedTile(heldIn("US", balances), heldIn("DE", balances), rates, dateText);
  }
  const held = heldIn(country, balances);
  if (held === null) return NO_BALANCE;
  return {
    value: formatMoney(held.amount),
    hasBalance: true,
    hint: `As of ${dateText(held.on)}`,
    enterHref: null,
  };
}
