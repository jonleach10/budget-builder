/**
 * The demo's stand-in for the database's tables: arrays in the visitor's browser, which
 * a reload starts over. It holds what the migrations say about each table that the
 * demo's screens read: its columns, what an insert leaves out, and the keys that reads
 * join by. `demoParity.test.ts` compares all of it with the real schema.
 */

export type Row = Record<string, unknown>;

/** Every column, with what a new row gets when an insert leaves it out. */
const COLUMNS = {
  accounts: {
    id: null,
    name: null,
    last_four: null,
    format: null,
    currency: null,
    country: null,
    is_savings: false,
  },
  budget_amounts: { month: null, country: null, category_id: null, amount_minor: null },
  categories: { id: null, name: null, position: 0 },
  fx_rates: { rate_date: null, base: null, quote: null, rate: null },
  reimbursement_links: {
    reimbursement_id: null,
    payment_id: null,
    amount_minor: null,
    currency: null,
    counted_minor: null,
    counted_currency: null,
  },
  rules: { id: null, match_on: null, value: null, position: 0, type: null, category_id: null },
  savings_balances: {
    id: null,
    account_id: null,
    balance_on: null,
    amount_minor: null,
    currency: null,
  },
  settings: { countries: null },
  trip_categories: {
    id: null,
    trip_id: null,
    name: null,
    position: 0,
    planned_minor: null,
    currency: "USD",
  },
  trips: { id: null, name: null },
  transaction_parts: {
    id: null,
    transaction_id: null,
    position: null,
    amount_minor: null,
    currency: null,
    type: null,
    category_id: null,
    note: null,
    trip_id: null,
    trip_category_id: null,
  },
  transactions: {
    id: null,
    account_id: null,
    fingerprint: null,
    posted_on: null,
    purchased_on: null,
    amount_minor: null,
    currency: null,
    description: null,
    purpose: null,
    original_amount_minor: null,
    original_currency: null,
    original_rate: null,
    bank_type: null,
    bank_category: null,
    ppd_id: null,
    ordering_party_id: null,
    transfer_number: null,
    balance_minor: null,
    base_amount_minor: null,
    base_currency: null,
    base_rate: null,
    type: null,
    category_id: null,
    category_source: null,
    suggested_category_id: null,
    note: null,
    hidden: false,
    possible_duplicate: false,
    transfer_pair_id: null,
    trip_id: null,
    trip_category_id: null,
  },
} as const satisfies Record<string, Row>;

export type TableName = keyof typeof COLUMNS;

export const TABLE_NAMES = Object.keys(COLUMNS) as TableName[];

/**
 * What a read joins by, named as in the schema. `many` is a key on the other table, so
 * the join gives a list of the rows that point here.
 */
export const JOINS: Readonly<
  Record<string, { from: TableName; to: TableName; near: string; far: string; many: boolean }>
> = {
  parts_transaction_fkey: {
    from: "transactions",
    to: "transaction_parts",
    near: "id",
    far: "transaction_id",
    many: true,
  },
  transactions_user_id_account_id_fkey: {
    from: "transactions",
    to: "accounts",
    near: "account_id",
    far: "id",
    many: false,
  },
  links_reimbursement_fkey: {
    from: "reimbursement_links",
    to: "transactions",
    near: "reimbursement_id",
    far: "id",
    many: false,
  },
  links_payment_fkey: {
    from: "reimbursement_links",
    to: "transactions",
    near: "payment_id",
    far: "id",
    many: false,
  },
};

/** Says what the demo's tables don't have, where a real database would refuse too. */
export class MemoryTableError extends Error {
  constructor(message: string) {
    super(`The demo's data can't answer that: ${message}.`);
    this.name = "MemoryTableError";
  }
}

export type MemoryTables = {
  rows: Record<TableName, Row[]>;
  /** In the form a stored row's ID has, counted up, so the same start gives the same IDs. */
  newId: () => string;
};

export function emptyTables(): MemoryTables {
  let last = 0;
  return {
    rows: Object.fromEntries(TABLE_NAMES.map((name) => [name, []])) as unknown as Record<
      TableName,
      Row[]
    >,
    newId() {
      last += 1;
      return `00000000-0000-4000-8000-${last.toString(16).padStart(12, "0")}`;
    },
  };
}

export function tableNamed(name: string): TableName {
  if (!Object.hasOwn(COLUMNS, name)) throw new MemoryTableError(`there's no table ${name}`);
  return name as TableName;
}

export function checkColumn(table: TableName, column: string): void {
  if (!Object.hasOwn(COLUMNS[table], column)) {
    throw new MemoryTableError(`${table} has no column ${column}`);
  }
}

/** Adds a row with the table's own values for what's left out, and gives it back. */
export function addRow(tables: MemoryTables, table: TableName, values: Row): Row {
  for (const column of Object.keys(values)) checkColumn(table, column);
  const row: Row = { ...COLUMNS[table], ...values };
  if ("id" in COLUMNS[table] && row.id === null) row.id = tables.newId();
  tables.rows[table].push(row);
  return row;
}

/** What the database would say when it refuses a change. Nothing of the change stays then. */
export class Refused extends Error {}

/**
 * Changes a stored row, with what the schema's triggers do about it: a row that loses its
 * category loses where the category came from, one that leaves its trip loses its place in
 * it, and a new type is refused while the old one's parts or links are still there.
 */
export function changeRow(tables: MemoryTables, table: TableName, row: Row, changes: Row): void {
  const { type } = row;
  Object.assign(row, changes);
  if (table !== "transactions") return;

  if ("category_id" in changes && row.category_id === null) row.category_source = null;
  if ("trip_id" in changes && row.trip_id === null) row.trip_category_id = null;
  if (row.type === type) return;
  if (type === "split" && tables.rows.transaction_parts.some((part) => part.transaction_id === row.id)) {
    throw new Refused("Only a split row can have parts.");
  }
  if (
    row.type === "reimbursement" &&
    tables.rows.reimbursement_links.some((link) => link.reimbursement_id === row.id)
  ) {
    throw new Refused("That row has old links. Choose its payments again.");
  }
}

/** Every row, copied, to go back to when a change is refused halfway. */
export function copyRows({ rows }: MemoryTables): MemoryTables["rows"] {
  return Object.fromEntries(
    Object.entries(rows).map(([table, stored]) => [table, stored.map((row) => ({ ...row }))]),
  ) as unknown as MemoryTables["rows"];
}
