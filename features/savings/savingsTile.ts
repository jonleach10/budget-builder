import { currencyFor, type Country } from "@/features/budget/budget";
import { BudgetError } from "@/features/budget/errors";
import { lastDayOf, shortDateAsOf } from "@/features/budget/months";
import { countryOf, type ScreenParams } from "@/features/budget/screenParams";
import { formatMoney, sumMinor, type Money } from "@/lib/money";
import { balancesAt, type AccountBalance, type SavingsData } from "./balancesAt";

/** The Overview's Savings Balance, as text. */
export type SavingsTile = {
  value: string;
  /** False when `value` says there's no balance. */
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

/**
 * The savings balance at the end of the selected month, which for the current
 * month is the newest one. No German account has a balance until the owner can
 * enter one (#94), so Combined's is the US one, and says so. A German balance
 * there is refused until #94 converts it, so it's never left out in silence.
 */
export function buildSavingsTile(
  { month, view }: ScreenParams,
  current: string,
  data: SavingsData,
): SavingsTile {
  const balances = balancesAt(data, lastDayOf(month));
  const combined = view === "combined";
  if (combined && heldIn("DE", balances) !== null) {
    throw new BudgetError("conversion-currency-mismatch");
  }

  const held = heldIn(countryOf(view) ?? "US", balances);
  if (held === null) return NO_BALANCE;

  const date = shortDateAsOf(held.on, current);
  return {
    value: formatMoney(held.amount),
    hasBalance: true,
    hint: combined
      ? `US only, as of ${date}. Germany has no balance yet.`
      : `As of ${date}`,
    enterHref: combined ? ENTER_HREF : null,
  };
}
