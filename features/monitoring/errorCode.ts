import type { BudgetErrorCode } from "@/features/budget/errors";
import type { FxErrorReason } from "@/features/fx/errors";
import type { StatementErrorCode } from "@/features/import/errors";
import type { MoneyErrorReason } from "@/lib/money";

// Records, so a code added to one of the types fails the type check until it's
// added here too.
const FX: Record<FxErrorReason, true> = {
  "bad-rate": true,
  "bad-request": true,
  "no-rate": true,
  "refused-address": true,
  "request-failed": true,
  "unexpected-response": true,
};

const MONEY: Record<MoneyErrorReason, true> = {
  malformed: true,
  "too-many-decimals": true,
  "out-of-range": true,
  "bad-currency": true,
};

const BUDGET: Record<BudgetErrorCode, true> = {
  "invalid-month": true,
  "invalid-amount": true,
  "entry-currency-mismatch": true,
  "invalid-date": true,
  "comparison-mismatch": true,
  "conversion-currency-mismatch": true,
  "unknown-account": true,
};

const STATEMENT: Record<StatementErrorCode, true> = {
  "unknown-format": true,
  "unknown-account": true,
  "account-format-mismatch": true,
  "mixed-accounts": true,
  "no-rows": true,
  "malformed-row": true,
  "invalid-date": true,
  "invalid-amount": true,
  "currency-mismatch": true,
  "balance-mismatch": true,
  "german-accounts-off": true,
};

/** Each typed error's codes, by the name it gives itself. */
const CODES = new Map<unknown, ReadonlySet<unknown>>([
  ["FxError", new Set(Object.keys(FX))],
  ["MoneyError", new Set(Object.keys(MONEY))],
  ["BudgetError", new Set(Object.keys(BUDGET))],
  ["StatementError", new Set(Object.keys(STATEMENT))],
]);

/** Whether the code is one the app gives this class of error. */
export function isCodeOf(errorClass: unknown, code: unknown): code is string {
  return CODES.get(errorClass)?.has(code) ?? false;
}

/**
 * The code of one of the app's own typed errors. It goes by name, because the
 * server bundles this module apart from the pages, so instanceof would compare
 * against another copy of the class.
 */
export function errorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) return undefined;

  const { name, code, reason } = error as Record<string, unknown>;
  return [code, reason].find((value) => isCodeOf(name, value)) as string | undefined;
}
