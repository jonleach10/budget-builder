import type { SupabaseClient } from "@supabase/supabase-js";
import { importRows } from "./importRows";
import { compare, readOr, readSelect, type SelectList, type Test } from "./memoryQuery";

import {
  addRow,
  changeRow,
  checkColumn,
  copyRows,
  JOINS,
  MemoryTableError,
  Refused,
  tableNamed,
  type MemoryTables,
  type Row,
  type TableName,
} from "./memoryTables";
import { setReimbursement, setSplit } from "./rowFunctions";

/**
 * Answers the calls the app's readers and import make to Supabase, from the demo's own
 * tables. It knows only the calls the demo's screens use: any other is missing here, so
 * a screen that starts to need one fails at once, in the tests, and never shows a
 * wrong figure.
 */

type Reply = { data: unknown; error: { message: string } | null; count: number | null };

type Conflict = { onConflict: string; ignoreDuplicates?: boolean };
type Write =
  | { kind: "insert"; rows: readonly Row[] }
  | ({ kind: "upsert"; rows: readonly Row[] } & Conflict)
  | { kind: "update"; changes: Row }
  | { kind: "delete" };
type Order = { column: string; ascending: boolean };

/** A filter on a joined row names it first, such as `account.is_savings`. */
type JoinedTest = { name: string; test: Test };

class MemoryQuery implements PromiseLike<Reply> {
  private list: SelectList = { columns: [], joins: [] };
  private readonly tests: Test[] = [];
  private readonly joinedTests: JoinedTest[] = [];
  private readonly orders: Order[] = [];
  private window: [from: number, to: number] = [0, Number.POSITIVE_INFINITY];
  private counts = false;
  private one: "one" | "one-or-none" | null = null;
  private write: Write | null = null;

  constructor(
    private readonly tables: MemoryTables,
    private readonly table: TableName,
  ) {}

  select(list: string, options: { count?: "exact" } = {}): this {
    this.list = readSelect(this.table, list);
    this.counts = options.count === "exact";
    return this;
  }

  private keep(column: string, operator: string, value: unknown): this {
    const matches = compare(operator, value);
    const [name, joined] = column.split(".");
    if (joined === undefined) {
      checkColumn(this.table, column);
      this.tests.push((row) => matches(row[column]));
      return this;
    }
    const join = this.list.joins.find((one) => one.name === name && one.inner);
    if (join === undefined) throw new MemoryTableError(`${name} isn't joined here`);
    checkColumn(JOINS[join.key].to, joined);
    this.joinedTests.push({ name, test: (row) => matches(row[joined]) });
    return this;
  }

  eq = (column: string, value: unknown) => this.keep(column, "eq", value);
  gte = (column: string, value: unknown) => this.keep(column, "gte", value);
  lte = (column: string, value: unknown) => this.keep(column, "lte", value);
  lt = (column: string, value: unknown) => this.keep(column, "lt", value);

  /** The app only ever tests for null this way. */
  is(column: string, value: null): this {
    checkColumn(this.table, column);
    this.tests.push((row) => row[column] === value);
    return this;
  }

  in(column: string, values: readonly string[]): this {
    checkColumn(this.table, column);
    this.tests.push((row) => values.includes(row[column] as string));
    return this;
  }

  or(filters: string): this {
    this.tests.push(readOr(this.table, filters));
    return this;
  }

  order(column: string, { ascending = true }: { ascending?: boolean } = {}): this {
    checkColumn(this.table, column);
    this.orders.push({ column, ascending });
    return this;
  }

  range(from: number, to: number): this {
    this.window = [from, to];
    return this;
  }

  limit = (count: number) => this.range(0, count - 1);

  maybeSingle(): this {
    this.one = "one-or-none";
    return this;
  }

  /** As Supabase's API does, an error unless exactly one row comes back. */
  single(): this {
    this.one = "one";
    return this;
  }

  insert(rows: Row | readonly Row[]): this {
    this.write = { kind: "insert", rows: [rows].flat() };
    return this;
  }

  upsert(rows: Row | readonly Row[], conflict: Conflict): this {
    this.write = { kind: "upsert", rows: [rows].flat(), ...conflict };
    return this;
  }

  update(changes: Row): this {
    for (const column of Object.keys(changes)) checkColumn(this.table, column);
    this.write = { kind: "update", changes };
    return this;
  }

  delete(): this {
    this.write = { kind: "delete" };
    return this;
  }

  private joinedTo(row: Row, { key }: SelectList["joins"][number]): Row[] {
    const { to, near, far } = JOINS[key];
    return this.tables.rows[to].filter((other) => other[far] === row[near]);
  }

  private matches(row: Row): boolean {
    return (
      this.tests.every((test) => test(row)) &&
      this.list.joins
        .filter(({ inner }) => inner)
        .every((join) => {
          const tests = this.joinedTests.filter(({ name }) => name === join.name);
          return this.joinedTo(row, join).some((other) => tests.every(({ test }) => test(other)));
        })
    );
  }

  private inOrder(a: Row, b: Row): number {
    for (const { column, ascending } of this.orders) {
      const [x, y] = [a[column], b[column]] as [string, string];
      if (x !== y) return (x < y ? -1 : 1) * (ascending ? 1 : -1);
    }
    return 0;
  }

  private shown(row: Row): Row {
    const pick = (from: Row, columns: readonly string[]) =>
      Object.fromEntries(columns.map((column) => [column, from[column]]));
    const joined = this.list.joins.map((join) => {
      const found = this.joinedTo(row, join).map((other) => pick(other, join.columns));
      return [join.name, JOINS[join.key].many ? found : (found[0] ?? null)];
    });
    return { ...pick(row, this.list.columns), ...Object.fromEntries(joined) };
  }

  /** Changes the tables, and gives back the rows it changed. */
  private written(write: Write): Row[] {
    const { tables, table } = this;
    if (write.kind === "insert") return write.rows.map((row) => addRow(tables, table, row));
    if (write.kind === "upsert") return upsertRows(tables, table, write);
    const found = tables.rows[table].filter((row) => this.matches(row));
    if (write.kind === "update") {
      for (const row of found) changeRow(tables, table, row, write.changes);
    } else {
      tables.rows[table] = tables.rows[table].filter((row) => !found.includes(row));
    }
    return found;
  }

  private answer(): Reply {
    const found =
      this.write === null
        ? this.tables.rows[this.table].filter((row) => this.matches(row))
        : this.written(this.write);
    if (this.orders.length > 0) found.sort((a, b) => this.inOrder(a, b));
    const [from, to] = this.window;
    const rows = found.slice(from, to + 1).map((row) => this.shown(row));
    const count = this.counts ? found.length : null;
    if (this.one === null) return { data: rows, error: null, count };
    if (rows.length > 1 || (this.one === "one" && rows.length === 0)) {
      return { data: null, error: { message: "Expected one row" }, count };
    }
    return { data: rows[0] ?? null, error: null, count };
  }

  /** Runs when it's awaited, as Supabase's own query does. */
  then<Done, Failed = never>(
    onDone?: ((reply: Reply) => Done | PromiseLike<Done>) | null,
    onFailed?: ((reason: unknown) => Failed | PromiseLike<Failed>) | null,
  ): Promise<Done | Failed> {
    return Promise.resolve()
      .then(() =>
        this.write === null ? this.answer() : attempt(this.tables, () => this.answer()),
      )
      .then(onDone as (reply: Reply) => Done, onFailed);
  }
}

/** A change is made whole or not at all: a refusal puts every row back as it was. */
function attempt(tables: MemoryTables, change: () => Reply): Reply {
  const before = copyRows(tables);
  try {
    return change();
  } catch (error) {
    if (!(error instanceof Refused)) throw error;
    tables.rows = before;
    return { data: null, error: { message: error.message }, count: null };
  }
}

function upsertRows(
  tables: MemoryTables,
  table: TableName,
  { rows, onConflict, ignoreDuplicates = false }: Extract<Write, { kind: "upsert" }>,
): Row[] {
  // The demo has one owner, so a key's owner column is always the same.
  const key = onConflict.split(",").filter((column) => column !== "user_id");
  for (const column of key) checkColumn(table, column);
  return rows.flatMap((values) => {
    const stored = tables.rows[table].find((row) => key.every((column) => row[column] === values[column]));
    if (stored === undefined) return [addRow(tables, table, values)];
    if (ignoreDuplicates) return [];
    changeRow(tables, table, stored, values);
    return [stored];
  });
}

/**
 * The database functions the demo's screens call. Each can refuse, and then nothing it did
 * stays, as in a transaction.
 */
const FUNCTIONS: Readonly<
  Record<string, (tables: MemoryTables, args: never) => unknown>
> = {
  import_transactions: importRows,
  set_reimbursement: setReimbursement,
  set_split: setSplit,
};

export function memoryClient(tables: MemoryTables): SupabaseClient {
  const client = {
    from: (name: string) => new MemoryQuery(tables, tableNamed(name)),
    async rpc(name: string, args: Record<string, unknown>) {
      if (!Object.hasOwn(FUNCTIONS, name)) {
        throw new MemoryTableError(`there's no function ${name}`);
      }
      return attempt(tables, () => ({
        data: FUNCTIONS[name](tables, args as never) ?? null,
        error: null,
        count: null,
      }));
    },
  };
  // The one cast. The readers and the import are typed against Supabase's whole
  // client, and use only the calls above.
  return client as unknown as SupabaseClient;
}
