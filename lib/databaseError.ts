/** Every database request that can fail, by what it does. The name is all a report says about it. */
export type DatabaseOperation =
  | "add-account"
  | "add-category"
  | "add-rule"
  | "add-savings-balance"
  | "add-trip"
  | "add-trip-category"
  | "add-trip-rows"
  | "change-category"
  | "change-review-rows"
  | "change-row"
  | "change-rule"
  | "change-savings-balance"
  | "change-trip"
  | "change-trip-category"
  | "clear-transfer-pair"
  | "copy-budget-amounts"
  | "count-backup-rows"
  | "count-category-use"
  | "delete-category"
  | "delete-rule"
  | "delete-savings-balance"
  | "delete-trip"
  | "delete-trip-category"
  | "import-transactions"
  | "pair-transfer"
  | "read-account-months"
  | "read-account-rows"
  | "read-accounts"
  | "read-any-row"
  | "read-backup"
  | "read-budget-amounts"
  | "read-categories"
  | "read-confirmed-rows"
  | "read-month-rows"
  | "read-nearby-rows"
  | "read-nearest-budget-amounts"
  | "read-payments"
  | "read-rates"
  | "read-recurring-rows"
  | "read-reimbursement-links"
  | "read-reimbursements"
  | "read-review-rows"
  | "read-row"
  | "read-rows-by-id"
  | "read-rules"
  | "read-savings-balances"
  | "read-savings-rows"
  | "read-settings"
  | "read-share-rows"
  | "read-shop-rows"
  | "read-split-shops"
  | "read-transfer-rows"
  | "read-trip-categories"
  | "read-trip-rows"
  | "read-trips"
  | "rename-account"
  | "save-budget-amounts"
  | "save-countries"
  | "set-reimbursement"
  | "set-split"
  | "undo-rule-sort"
  | "undo-transfer-pair";

/**
 * A database request that failed. It takes the operation's name only, because
 * the database's own error can quote the row it failed on.
 */
export class DatabaseError extends Error {
  readonly code: DatabaseOperation;

  constructor(code: DatabaseOperation) {
    super("A database request failed.");
    this.name = "DatabaseError";
    this.code = code;
  }
}
