import { ignoreCase } from "@/features/categorize/text";

/** A row of the categories table. */
export type CategoryRow = { id: string; name: string; position: number };

/** Everything stored that a category's deletion would change or remove. */
export type CategoryUsage = {
  transactions: number;
  /** Parts of split rows. The row itself has no category, so it isn't in `transactions`. */
  splitParts: number;
  rules: number;
  budgetAmounts: number;
};

export type NameCheck =
  | { ok: true; name: string }
  | { ok: false; message: string };

export const DUPLICATE_NAME =
  "A category with this name already exists. Enter a different name.";

/** Equal for names that a table would show as the same category. */
function nameKey(name: string): string {
  return ignoreCase(name.trim().replace(/\s+/g, " "));
}

/**
 * The schema only refuses an exact repeat, but two names that differ by case or
 * by a run of spaces would look like one category. ownId is the category being
 * renamed, which can keep its name or change only its case.
 */
export function validateCategoryName(
  name: string,
  categories: readonly CategoryRow[],
  ownId?: string,
): NameCheck {
  const clean = name.trim();
  if (clean === "") return { ok: false, message: "Enter a category name." };

  const taken = categories.some(
    (category) =>
      category.id !== ownId && nameKey(category.name) === nameKey(clean),
  );
  return taken ? { ok: false, message: DUPLICATE_NAME } : { ok: true, name: clean };
}

function counted(count: number, noun: string): string {
  return `${count.toLocaleString("en-US")} ${noun}${count === 1 ? "" : "s"}`;
}

/**
 * Gives the reason a category can't be deleted, or null if it can be.
 *
 * A stored budget amount comes first, because it's final: clearing one stores 0
 * and keeps the row, so changing the rows and rules wouldn't help. The count
 * holds amounts of 0, and German amounts that US Only hides, so the message
 * gives no count, amount or country. Split parts are named only when there are
 * some, because most owners never split a row.
 */
export function deleteRefusal({
  transactions,
  splitParts,
  rules,
  budgetAmounts,
}: CategoryUsage): string | null {
  if (transactions + splitParts + rules + budgetAmounts === 0) return null;

  if (budgetAmounts > 0) {
    return (
      "This category can't be deleted because it's been used in a budget. " +
      "Budgets keep every category they've used, even at 0.00. " +
      "You can rename it instead."
    );
  }

  const parts = splitParts === 0 ? "" : `, ${counted(splitParts, "split part")}`;
  return (
    "This category can't be deleted because it has " +
    `${counted(transactions, "transaction")}${parts} and ${counted(rules, "rule")}. ` +
    "Change those first, then try again."
  );
}
