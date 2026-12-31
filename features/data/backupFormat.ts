/**
 * What `data.json` in a backup holds. This is the one definition of the format,
 * for the app that writes it and the script that restores it, so it imports
 * nothing: Node can run a script that loads this file as it is.
 */

/** Raise this with any change to what the file holds, a new table or column included. */
export const BACKUP_FORMAT_VERSION = 6;

/** The exact copy's name inside the zip. */
export const BACKUP_DATA_FILE = "data.json";

/** A stored value, as Supabase's API writes it in JSON. */
type BackupValue = string | number | boolean | null;

export type BackupRow = Readonly<Record<string, BackupValue>>;

type BackupTable = {
  name: string;
  /** Every column, in the table's own order. */
  columns: readonly string[];
  /** Columns Postgres works out itself. They're in the file, and a restore leaves them out. */
  generated: readonly string[];
  /**
   * The columns the rows are sorted by. For one owner's rows, they identify a
   * row, and none is one the owner can change, such as `position`, because a row
   * that moves while its table is read could be missed.
   */
  order: readonly [string, ...string[]];
};

/** Every table, each after the tables its rows point to, so a restore can load them in this order. */
export const BACKUP_TABLES = [
  {
    name: "accounts",
    columns: [
      "id",
      "user_id",
      "name",
      "last_four",
      "format",
      "currency",
      "country",
      "created_at",
      "is_savings",
    ],
    generated: [],
    order: ["id"],
  },
  {
    name: "savings_balances",
    columns: ["id", "user_id", "account_id", "balance_on", "amount_minor", "currency"],
    generated: [],
    order: ["id"],
  },
  {
    name: "categories",
    columns: ["id", "user_id", "name", "position"],
    generated: [],
    order: ["id"],
  },
  {
    name: "trips",
    columns: ["id", "user_id", "name", "created_at"],
    generated: [],
    order: ["id"],
  },
  {
    name: "trip_categories",
    columns: ["id", "user_id", "trip_id", "name", "position", "planned_minor", "currency"],
    generated: [],
    order: ["id"],
  },
  {
    name: "transactions",
    columns: [
      "id",
      "user_id",
      "account_id",
      "fingerprint",
      "posted_on",
      "purchased_on",
      "amount_minor",
      "currency",
      "description",
      "purpose",
      "original_amount_minor",
      "original_currency",
      "original_rate",
      "bank_type",
      "bank_category",
      "ppd_id",
      "ordering_party_id",
      "transfer_number",
      "balance_minor",
      "base_amount_minor",
      "base_currency",
      "base_rate",
      "type",
      "category_id",
      "category_source",
      "suggested_category_id",
      "note",
      "hidden",
      "possible_duplicate",
      "transfer_pair_id",
      "created_at",
      "trip_id",
      "trip_category_id",
    ],
    generated: [],
    order: ["posted_on", "id"],
  },
  {
    name: "reimbursement_links",
    columns: [
      "user_id",
      "reimbursement_id",
      "payment_id",
      "amount_minor",
      "currency",
      "counted_minor",
      "counted_currency",
    ],
    generated: [],
    order: ["reimbursement_id", "payment_id"],
  },
  {
    name: "transaction_parts",
    columns: [
      "id",
      "user_id",
      "transaction_id",
      "position",
      "amount_minor",
      "currency",
      "type",
      "category_id",
      "note",
      "trip_id",
      "trip_category_id",
    ],
    generated: [],
    order: ["id"],
  },
  {
    name: "rules",
    columns: ["id", "user_id", "match_on", "value", "position", "type", "category_id"],
    generated: [],
    order: ["id"],
  },
  {
    name: "budget_amounts",
    columns: ["user_id", "month", "country", "category_id", "amount_minor", "currency"],
    generated: ["currency"],
    order: ["month", "country", "category_id"],
  },
  {
    name: "fx_rates",
    columns: ["user_id", "rate_date", "base", "quote", "rate"],
    generated: [],
    order: ["rate_date", "base", "quote"],
  },
  {
    name: "settings",
    columns: [
      "user_id",
      "base_currency",
      "countries",
      "backup_attempted_at",
      "backup_succeeded_at",
    ],
    generated: [],
    order: ["user_id"],
  },
] as const satisfies readonly BackupTable[];

export type BackupTableName = (typeof BACKUP_TABLES)[number]["name"];

/** Every table's rows, each exactly as it was read. */
type BackupRows = Readonly<Record<BackupTableName, readonly BackupRow[]>>;

export type BackupData = {
  formatVersion: typeof BACKUP_FORMAT_VERSION;
  /** When the backup was made, as an ISO 8601 time in UTC. */
  madeAt: string;
  /** How many rows each table holds, for a restore to check the file against. */
  counts: Readonly<Record<BackupTableName, number>>;
  rows: BackupRows;
};
