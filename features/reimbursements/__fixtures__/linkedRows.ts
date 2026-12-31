import { createBudget, type Country } from "@/features/budget/budget";
import { compareBudget } from "@/features/budget/compareBudget";
import { convertMoney } from "@/features/fx/convertMoney";
import { sumMinor } from "@/lib/money";
import {
  countRows,
  leftOverIncome,
  type CountableRow,
  type ReimbursementLink,
} from "../countedAmounts";

/** Made-up rows and links for the spec's worked examples. Nothing here is real. */

export type SampleRow = CountableRow & {
  postedOn: string;
  category: string | null;
  country: Country;
};

type SampleOptions = {
  postedOn: string;
  minor: number;
  currency?: "USD" | "EUR";
  rate?: string;
};

/** Locks the USD amount at the row's own rate, as import does. */
function sampleRow(
  id: string,
  { postedOn, minor, currency = "USD", rate = "1" }: SampleOptions,
): Omit<SampleRow, "type" | "category"> {
  const amount = { minor, currency };
  return {
    id,
    postedOn,
    country: currency === "EUR" ? "DE" : "US",
    hidden: false,
    amount,
    base: convertMoney(amount, rate, "USD"),
    baseRate: rate,
  };
}

export function payment(
  id: string,
  { category = "Dining", ...options }: SampleOptions & { category?: string },
): SampleRow {
  return { ...sampleRow(id, options), type: "spending", category };
}

export function reimbursement(id: string, options: SampleOptions): SampleRow {
  return { ...sampleRow(id, options), type: "reimbursement", category: null };
}

/** With one amount, both rows are in the same currency. */
export function link(
  moneyIn: CountableRow,
  moneyOut: CountableRow,
  amountMinor: number,
  countedMinor = amountMinor,
): ReimbursementLink {
  return {
    reimbursementId: moneyIn.id,
    paymentId: moneyOut.id,
    amountMinor,
    countedMinor,
    reimbursement: moneyIn,
    payment: moneyOut,
  };
}

export type SampleView = "us" | "germany" | "combined";

/**
 * A month's figures the way the app will work them out: the existing
 * compareBudget for spending, on counted amounts, and Income with what's left
 * over on reimbursements added.
 */
export function monthFigures(
  rows: readonly SampleRow[],
  links: readonly ReimbursementLink[],
  month: string,
  view: SampleView = "combined",
) {
  const country = view === "germany" ? "DE" : "US";
  const shown = countRows(rows, links).filter(
    (row) => !row.hidden && (view === "combined" || row.country === country),
  );
  const { categories } = compareBudget(
    createBudget(month, country, {}),
    shown
      .filter(({ type }) => type === "spending")
      .map((row) => ({
        postedOn: row.postedOn,
        category: row.category,
        amount: view === "combined" ? row.countedBase : row.counted,
      })),
  );

  const income = leftOverIncome(
    shown,
    month,
    view === "combined"
      ? { amounts: "usd" }
      : { amounts: "own", currency: country === "DE" ? "EUR" : "USD" },
  ).minor;
  const spending = sumMinor(categories.map(({ spent }) => spent));

  return {
    spent: Object.fromEntries(
      categories.map(({ category, spent }) => [category, spent]),
    ),
    income,
    spending,
    netSaved: income - spending,
  };
}
