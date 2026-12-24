import { BudgetError, type BudgetErrorCode } from "@/features/budget/errors";
import { FxError, type FxErrorReason } from "@/features/fx/errors";
import { StatementError, type StatementErrorCode } from "@/features/import/errors";
import { DatabaseError, type DatabaseOperation } from "@/lib/databaseError";
import { MoneyError, type MoneyErrorReason } from "@/lib/money";
import { ReadRowsError } from "@/lib/readAllRows";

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
  "import-transactions": true,
  "read-accounts": true,
  "read-categories": true,
  "read-confirmed-rows": true,
  "read-nearby-rows": true,
  "read-rates": true,
  "read-rules": true,
  "read-settings": true,
} satisfies Record<DatabaseOperation, boolean>;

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
  ...cases(STATEMENT, (code) => new StatementError(code)),
  ...cases(DATABASE, (code) => new DatabaseError(code)),
  ...cases(DATABASE, (code) => new ReadRowsError(code)),
];
