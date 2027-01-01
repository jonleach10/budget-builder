import type { SupabaseClient } from "@supabase/supabase-js";
import { importRows } from "./importRows";
import { compare, readOr, readSelect, type SelectList, type Test } from "./memoryQuery";
import {
  checkColumn,
  JOINS,
  MemoryTableError,
  tableNamed,
  type MemoryTables,
  type Row,
  type TableName,
} from "./memoryTables";

/**
 * Answers the calls the app's readers and import make to Supabase, from the demo's own
 * tables. It knows only the calls the demo's screens use: any other is missing here, so
 * a screen that starts to need one fails at once, in the tests, and never shows a
 * wrong figure.
 */

type Reply = { data: unknown; error: null; count: number | null };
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

  private answer(): Reply {
    const found = this.tables.rows[this.table].filter((row) => this.matches(row));
    if (this.orders.length > 0) found.sort((a, b) => this.inOrder(a, b));
    const [from, to] = this.window;
    const rows = found.slice(from, to + 1).map((row) => this.shown(row));
    const count = this.counts ? found.length : null;
    if (this.one === null) return { data: rows, error: null, count };
    if (rows.length > 1) throw new MemoryTableError("more than one row matches");
    return { data: rows[0] ?? null, error: null, count };
  }

  /** Runs when it's awaited, as Supabase's own query does. */
  then<Done, Failed = never>(
    onDone?: ((reply: Reply) => Done | PromiseLike<Done>) | null,
    onFailed?: ((reason: unknown) => Failed | PromiseLike<Failed>) | null,
  ): Promise<Done | Failed> {
    return Promise.resolve()
      .then(() => this.answer())
      .then(onDone as (reply: Reply) => Done, onFailed);
  }
}

/** The database functions the demo's screens call. */
const FUNCTIONS = { import_transactions: importRows } as const;

export function memoryClient(tables: MemoryTables): SupabaseClient {
  const client = {
    from: (name: string) => new MemoryQuery(tables, tableNamed(name)),
    async rpc(name: string, args: Record<string, unknown>) {
      if (!Object.hasOwn(FUNCTIONS, name)) {
        throw new MemoryTableError(`there's no function ${name}`);
      }
      const answer = FUNCTIONS[name as keyof typeof FUNCTIONS];
      return { data: answer(tables, args as Parameters<typeof importRows>[1]), error: null };
    },
  };
  // The one cast. The readers and the import are typed against Supabase's whole
  // client, and use only the calls above.
  return client as unknown as SupabaseClient;
}
