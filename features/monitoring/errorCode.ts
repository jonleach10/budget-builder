import type { LoginErrorCode } from "@/features/auth/loginError";
import type { BudgetErrorCode } from "@/features/budget/errors";
import type { BackupErrorCode } from "@/features/data/backupError";
import type { FxErrorReason } from "@/features/fx/errors";
import type { StatementErrorCode } from "@/features/import/errors";
import type { ReimbursementErrorCode } from "@/features/reimbursements/errors";
import type { SplitErrorCode } from "@/features/splits/errors";
import type { TripErrorCode } from "@/features/trips/errors";
import type { DatabaseOperation } from "@/lib/databaseError";
import type { MoneyErrorReason } from "@/lib/money";
import type { TestErrorCode } from "./testError";

// Whether the app reports a failure it handled. True means something broke.
// False means the owner has seen it on screen and can put it right. A crash that
// nothing caught is reported whatever its code. Records, so a code added to one
// of the types fails the type check until it's placed.

/** The rate service, or how the app asked it. None of it is the owner's to fix. */
const FX: Record<FxErrorReason, boolean> = {
  "bad-rate": true,
  "bad-request": true,
  // The service answered, and had no rate for 7 days, or a row is in a currency the app can't convert.
  "no-rate": true,
  "refused-address": true,
  "request-failed": true,
  "unexpected-response": true,
};

/**
 * An amount that can't be read is caught where it's typed or read (amountInput.ts
 * and adapters/fields.ts), so this is the app's own arithmetic, or a readable
 * amount too large to convert, which no real statement has.
 */
const MONEY: Record<MoneyErrorReason, boolean> = {
  malformed: true,
  "too-many-decimals": true,
  "out-of-range": true,
  "bad-currency": true,
};

/** The app put a month, an account or a currency together wrongly. */
const BUDGET: Record<BudgetErrorCode, boolean> = {
  "invalid-month": true,
  "invalid-amount": true,
  "entry-currency-mismatch": true,
  "invalid-date": true,
  "comparison-mismatch": true,
  "conversion-currency-mismatch": true,
  "unknown-account": true,
};

/** Stored links that don't add up, which set_reimbursement refuses to save. */
const REIMBURSEMENT: Record<ReimbursementErrorCode, boolean> = {
  "payment-overfilled": true,
  "reimbursement-overused": true,
  "negative-side": true,
  "currency-mismatch": true,
};

/** Stored parts that don't add up, which the database refuses, or the app's own arithmetic. */
const SPLIT: Record<SplitErrorCode, boolean> = {
  "bad-split": true,
  "currency-mismatch": true,
  "cannot-spread": true,
};

/** Stored rows that a foreign key or import keeps right, or the app's own mistake. */
const TRIP: Record<TripErrorCode, boolean> = {
  "unknown-trip-category": true,
  "not-in-usd": true,
};

/** The statement or its account's setup, which the message explains. */
const STATEMENT: Record<StatementErrorCode, boolean> = {
  "unknown-format": false,
  "unknown-account": false,
  "account-format-mismatch": false,
  "mixed-accounts": false,
  "no-rows": false,
  "malformed-row": false,
  "invalid-date": false,
  "invalid-amount": false,
  "currency-mismatch": false,
  "balance-mismatch": false,
  "german-accounts-off": false,
};

/** A failed request to the database. */
const DATABASE: Record<DatabaseOperation, boolean> = {
  "add-account": true,
  "add-category": true,
  "add-rule": true,
  "add-savings-balance": true,
  "add-trip": true,
  "add-trip-category": true,
  "add-trip-rows": true,
  "change-category": true,
  "change-review-rows": true,
  "change-row": true,
  "change-rule": true,
  "change-savings-balance": true,
  "change-trip": true,
  "change-trip-category": true,
  "clear-transfer-pair": true,
  "copy-budget-amounts": true,
  "count-backup-rows": true,
  "count-category-use": true,
  "delete-category": true,
  "delete-rule": true,
  "delete-savings-balance": true,
  "delete-trip": true,
  "delete-trip-category": true,
  "import-transactions": true,
  "pair-transfer": true,
  "read-account-months": true,
  "read-account-rows": true,
  "read-accounts": true,
  "read-any-row": true,
  "read-backup": true,
  "read-budget-amounts": true,
  "read-categories": true,
  "read-confirmed-rows": true,
  "read-month-rows": true,
  "read-nearby-rows": true,
  "read-nearest-budget-amounts": true,
  "read-payments": true,
  "read-rates": true,
  "read-recurring-rows": true,
  "read-reimbursement-links": true,
  "read-reimbursements": true,
  "read-review-rows": true,
  "read-row": true,
  "read-rows-by-id": true,
  "read-rules": true,
  "read-savings-balances": true,
  "read-savings-rows": true,
  "read-settings": true,
  "read-share-rows": true,
  "read-shop-rows": true,
  "read-split-shops": true,
  "read-transfer-rows": true,
  "read-trip-categories": true,
  "read-trip-rows": true,
  "read-trips": true,
  "rename-account": true,
  "save-budget-amounts": true,
  "save-countries": true,
  "set-reimbursement": true,
  "set-split": true,
  "undo-rule-sort": true,
  "undo-transfer-pair": true,
};

/** A backup that read its tables and stopped. */
const BACKUP: Record<BackupErrorCode, boolean> = {
  // The message says which one to update.
  "app-newer": false,
  "app-older": false,
  // A second try works.
  "changed-meanwhile": false,
  // Every owner has a settings row before Settings opens, so none means the session or the rules are wrong.
  "nothing-readable": true,
  "table-incomplete": true,
};

/** The login service broke, or the browser couldn't reach it. What was typed never becomes one. */
const LOGIN: Record<LoginErrorCode, boolean> = {
  "add-authenticator": true,
  "check-code": true,
  "list-authenticators": true,
  "load-log-out": true,
  "log-in": true,
  "log-out": true,
  // The proxy only sends someone to Enter Code who has one.
  "no-authenticator": true,
  "remove-authenticator": true,
};

/** Made on purpose, to check that a report arrives. */
const TEST: Record<TestErrorCode, boolean> = { "test-error": true };

/** Each typed error's codes, by the name it gives itself. */
const TABLES = new Map<unknown, Readonly<Record<string, boolean>>>([
  ["FxError", FX],
  ["MoneyError", MONEY],
  ["BudgetError", BUDGET],
  ["ReimbursementError", REIMBURSEMENT],
  ["SplitError", SPLIT],
  ["TripError", TRIP],
  ["StatementError", STATEMENT],
  ["DatabaseError", DATABASE],
  ["ReadRowsError", DATABASE],
  ["BackupError", BACKUP],
  ["LoginError", LOGIN],
  ["TestError", TEST],
]);

/** Whether the code is one the app gives this class of error. */
export function isCodeOf(errorClass: unknown, code: unknown): code is string {
  const table = TABLES.get(errorClass);
  return table !== undefined && typeof code === "string" && Object.hasOwn(table, code);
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

/** Whether a caught failure is one to report. One with no code of the app's own is, because nobody expected it. */
export function isReported(failure: unknown): boolean {
  const code = errorCode(failure);
  if (code === undefined) return true;
  return TABLES.get((failure as Error).name)?.[code] ?? true;
}
