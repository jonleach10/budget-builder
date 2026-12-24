/** Every database request that can fail, by what it does. The name is all a report says about it. */
export type DatabaseOperation =
  | "import-transactions"
  | "read-accounts"
  | "read-categories"
  | "read-confirmed-rows"
  | "read-nearby-rows"
  | "read-rates"
  | "read-rules"
  | "read-settings";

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
