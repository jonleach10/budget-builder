import { formatMoney, formatPlainAmount, sumMinor } from "@/lib/money";
import { checkAmount } from "./amountInput";
import type { BudgetLine, ReadyBudgetScreen } from "./budgetScreenData";
import { usedPercent } from "./viewFigures";

/**
 * The Budget screen once Save Budget's amounts are stored, worked out the way
 * `saveBudget` stores them and `buildBudgetScreen` shows them: a typed amount
 * replaces the line's, a cleared amount that was saved becomes 0, and a blank
 * one that wasn't stays blank. One amount the server would refuse refuses the
 * whole save, so nothing changes. Combined can't be edited, so it never
 * changes. The screen given is never changed, so dropping the result is the
 * whole undo.
 */
export function withSavedAmounts(
  screen: ReadyBudgetScreen,
  amounts: Readonly<Record<string, string>>,
): ReadyBudgetScreen {
  if (screen.country === null) return screen;
  const { currency } = screen;

  const typed = new Map<string, number | null>();
  for (const [categoryId, text] of Object.entries(amounts)) {
    const check = checkAmount(text, currency);
    if (!check.ok) return screen;
    typed.set(categoryId, check.minor);
  }

  const money = (minor: number) => formatMoney({ minor, currency });
  const lines = screen.lines.map((line): BudgetLine => {
    if (!typed.has(line.categoryId)) return line;
    const saved = line.amountInput !== "";
    const minor = typed.get(line.categoryId) ?? (saved ? 0 : null);
    if (minor === null) return line;

    const { spent } = line.figures;
    const remaining = sumMinor([minor, -spent]);
    const percent = usedPercent(spent, minor);
    return {
      ...line,
      amountInput: formatPlainAmount({ minor, currency }),
      budgeted: money(minor),
      remaining: money(remaining),
      over: remaining < 0,
      used: { percent: Math.min(percent, 100), label: `${percent}% used` },
      figures: { budgeted: minor, spent },
    };
  });

  const total = (pick: (line: BudgetLine) => number) => sumMinor(lines.map(pick));
  const remaining = total(({ figures }) => sumMinor([figures.budgeted, -figures.spent]));

  return {
    ...screen,
    // A month with any amount stored needs no first-budget or copy prompt.
    setup: lines.some(({ amountInput }) => amountInput !== "")
      ? { kind: "has-amounts" }
      : screen.setup,
    lines,
    totals: {
      budgeted: money(total(({ figures }) => figures.budgeted)),
      spent: money(total(({ figures }) => figures.spent)),
      remaining: money(remaining),
      over: remaining < 0,
    },
  };
}
