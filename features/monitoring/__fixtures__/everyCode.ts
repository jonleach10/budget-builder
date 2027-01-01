import { LoginError, type LoginErrorCode } from "@/features/auth/loginError";
import { BudgetError, type BudgetErrorCode } from "@/features/budget/errors";
import { BackupError, type BackupErrorCode } from "@/features/data/backupError";
import { FxError, type FxErrorReason } from "@/features/fx/errors";
import { StatementError, type StatementErrorCode } from "@/features/import/errors";
import { ReimbursementError, type ReimbursementErrorCode } from "@/features/reimbursements/errors";
import { SplitError, type SplitErrorCode } from "@/features/splits/errors";
import { TripError, type TripErrorCode } from "@/features/trips/errors";
import { DatabaseError, type DatabaseOperation } from "@/lib/databaseError";
import { MoneyError, type MoneyErrorReason } from "@/lib/money";
import { ReadRowsError } from "@/lib/readAllRows";
import { TestError, type TestErrorCode } from "../testError";

/**
 * The table in errorCode.ts once more, so a changed answer has to be changed
 * here too. A new code fails the type check in both places until someone decides
 * on it.
 */
const FX = {
  "bad-rate": true,
  "bad-request": true,
  "no-rate": true,
  "refused-address": true,
  "request-failed": true,
  "unexpected-response": true,
} satisfies Record<FxErrorReason, boolean>;

const MONEY = {
  malformed: true,
  "too-many-decimals": true,
  "out-of-range": true,
  "bad-currency": true,
} satisfies Record<MoneyErrorReason, boolean>;

const BUDGET = {
  "invalid-month": true,
  "invalid-amount": true,
  "entry-currency-mismatch": true,
  "invalid-date": true,
  "comparison-mismatch": true,
  "conversion-currency-mismatch": true,
  "unknown-account": true,
} satisfies Record<BudgetErrorCode, boolean>;

const REIMBURSEMENT = {
  "payment-overfilled": true,
  "reimbursement-overused": true,
  "negative-side": true,
  "currency-mismatch": true,
} satisfies Record<ReimbursementErrorCode, boolean>;

const SPLIT = {
  "bad-split": true,
  "currency-mismatch": true,
  "cannot-spread": true,
} satisfies Record<SplitErrorCode, boolean>;

const TRIP = {
  "unknown-trip-category": true,
  "not-in-usd": true,
} satisfies Record<TripErrorCode, boolean>;

const STATEMENT = {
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
} satisfies Record<StatementErrorCode, boolean>;

const DATABASE = {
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
} satisfies Record<DatabaseOperation, boolean>;

const BACKUP = {
  "app-newer": false,
  "app-older": false,
  "changed-meanwhile": false,
  "nothing-readable": true,
  "table-incomplete": true,
} satisfies Record<BackupErrorCode, boolean>;

const LOGIN = {
  "add-authenticator": true,
  "check-code": true,
  "list-authenticators": true,
  "load-log-out": true,
  "log-in": true,
  "log-out": true,
  "no-authenticator": true,
  "remove-authenticator": true,
} satisfies Record<LoginErrorCode, boolean>;

const TEST = { "test-error": true } satisfies Record<TestErrorCode, boolean>;

function cases<Code extends string>(
  table: Record<Code, boolean>,
  make: (code: Code) => Error,
): [name: string, code: string, error: Error, reported: boolean][] {
  return (Object.entries(table) as [Code, boolean][]).map(([code, reported]) => {
    const error = make(code);
    return [error.name, code, error, reported];
  });
}

/** An error of each class with each of its codes, and whether it's reported. */
export const EVERY_CODE = [
  ...cases(FX, (code) => new FxError(code)),
  ...cases(MONEY, (code) => new MoneyError(code)),
  ...cases(BUDGET, (code) => new BudgetError(code)),
  ...cases(REIMBURSEMENT, (code) => new ReimbursementError(code)),
  ...cases(SPLIT, (code) => new SplitError(code)),
  ...cases(TRIP, (code) => new TripError(code)),
  ...cases(STATEMENT, (code) => new StatementError(code)),
  ...cases(DATABASE, (code) => new DatabaseError(code)),
  ...cases(DATABASE, (code) => new ReadRowsError(code)),
  ...cases(BACKUP, (code) => new BackupError(code)),
  ...cases(LOGIN, (code) => new LoginError(code)),
  ...cases(TEST, () => new TestError()),
];
