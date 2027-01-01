import type { SupabaseClient } from "@supabase/supabase-js";

const SERVER_LIMIT = 1000;

type Row = Readonly<Record<string, unknown>>;

export type Tables = Readonly<Record<string, readonly Row[]>>;

/** One request, as the fake answered it. */
export type RecordedRequest = {
  table: string;
  columns: string;
  /** The filters, in PostgREST's words, such as `hidden=eq.false`. */
  filters: string[];
  counted: boolean;
  /**
   * 1 plus the latest wave that had answered before this was asked, so the
   * highest wave is the number of round trips made one after another.
   */
  wave: number;
  rows: number;
  /** The reply's JSON length, about what the API would send. */
  bytes: number;
};

export type RecordingOptions = {
  /** Leaves out the count a query asks for, as the reads did before they asked. */
  countless?: boolean;
  /** A table whose reads fail, the way a failed request does. */
  failingTable?: string;
  /** A filter, such as `account_id=eq.acct-1`, whose reads fail. */
  failingFilter?: string;
  /** The columns, as the read lists them, whose reads fail. */
  failingColumns?: string;
};

type Order = { column: string; ascending: boolean };

function compare(a: unknown, b: unknown): number {
  if (a === b) return 0;
  if (a === null || a === undefined) return 1;
  if (b === null || b === undefined) return -1;
  return String(a) < String(b) ? -1 : 1;
}

/**
 * The names a reply gives its columns. A joined row, `name:table!key(columns)`,
 * comes back under its name, so a table in memory holds it there.
 */
function namesIn(list: string): string[] {
  return list
    .replace(/\([^)]*\)/g, "")
    .split(",")
    .map((column) => column.trim().split(":")[0]);
}

/** A filter on a joined row, such as `account.is_savings`, looks inside it. */
function valueAt(row: Row, column: string): unknown {
  return column
    .split(".")
    .reduce<unknown>((value, name) => (value as Row | undefined)?.[name], row);
}

/**
 * Answers reads the way Supabase's API does, from tables in memory: no reply
 * holds more than the server limit, a reply holds only the columns asked for,
 * and a column the table doesn't have fails the request. Each request answers
 * on a later turn of the event loop, so requests asked for together are in
 * flight together, and it records each one with its wave.
 */
export function recordingClient(tables: Tables, options: RecordingOptions = {}) {
  const requests: RecordedRequest[] = [];
  let answeredWave = 0;

  function from(table: string) {
    const rows = tables[table] ?? [];
    const known = new Set(rows.flatMap((row) => Object.keys(row)));
    const tests: ((row: Row) => boolean)[] = [];
    const filters: string[] = [];
    const orders: Order[] = [];
    const unknown: string[] = [];
    let columns = "*";
    let counted = false;
    let first = 0;
    let last = Number.MAX_SAFE_INTEGER;
    let limit = Number.MAX_SAFE_INTEGER;
    let single = false;

    /** A column of a joined row has to be in one of them, as one of the table's own has to. */
    function check(column: string) {
      const isKnown = column.includes(".")
        ? rows.some((row) => valueAt(row, column) !== undefined)
        : known.has(column);
      if (rows.length > 0 && !isKnown) unknown.push(column);
    }

    function keep(
      column: string,
      operator: string,
      value: unknown,
      test: (field: unknown) => boolean,
    ) {
      check(column);
      filters.push(`${column}=${operator}.${String(value)}`);
      tests.push((row) => test(valueAt(row, column)));
      return builder;
    }

    const builder = {
      select(list = "*", selectOptions: { count?: "exact" } = {}) {
        columns = list;
        counted = selectOptions.count === "exact";
        return builder;
      },
      eq: (column: string, value: unknown) =>
        keep(column, "eq", value, (field) => field === value),
      gt: (column: string, value: string) =>
        keep(column, "gt", value, (field) => compare(field, value) > 0),
      gte: (column: string, value: string) =>
        keep(column, "gte", value, (field) => compare(field, value) >= 0),
      lt: (column: string, value: string) =>
        keep(column, "lt", value, (field) => compare(field, value) < 0),
      lte: (column: string, value: string) =>
        keep(column, "lte", value, (field) => compare(field, value) <= 0),
      in: (column: string, list: readonly unknown[]) =>
        keep(column, "in", `(${list.join(",")})`, (field) =>
          list.includes(field),
        ),
      /** Takes `column.eq.value` and `column.not.is.null`, the two forms the reads tested with it send. */
      or(list: string) {
        const wanted = list.split(",").map((filter) => {
          const isSet = filter.endsWith(".not.is.null");
          const [column, value] = isSet ? [filter.split(".")[0], ""] : filter.split(".eq.");
          check(column);
          return (row: Row) => (isSet ? row[column] !== null : row[column] === value);
        });
        filters.push(`or=(${list})`);
        tests.push((row) => wanted.some((test) => test(row)));
        return builder;
      },
      order(column: string, orderOptions: { ascending?: boolean } = {}) {
        check(column);
        orders.push({ column, ascending: orderOptions.ascending ?? true });
        return builder;
      },
      limit(count: number) {
        limit = count;
        return builder;
      },
      /** One row or null, as the settings read asks. */
      maybeSingle() {
        single = true;
        return builder;
      },
      range(start: number, end: number) {
        first = start;
        last = end;
        return builder;
      },
      then(
        onDone: (reply: unknown) => unknown,
        onFailed: (reason: unknown) => unknown,
      ) {
        const wave = answeredWave + 1;
        const picked = columns === "*" ? null : namesIn(columns);
        for (const column of picked ?? []) check(column);

        const failed =
          unknown.length > 0 ||
          options.failingTable === table ||
          options.failingColumns === columns ||
          (options.failingFilter !== undefined &&
            filters.includes(options.failingFilter));
        const matching = rows
          .filter((row) => tests.every((test) => test(row)))
          .map((row, index) => ({ row, index }))
          .sort((a, b) => {
            for (const { column, ascending } of orders) {
              const order = compare(a.row[column], b.row[column]);
              if (order !== 0) return ascending ? order : -order;
            }
            return a.index - b.index;
          })
          .map(({ row }) => row);
        const data = matching
          .slice(first, Math.min(last + 1, first + SERVER_LIMIT))
          .slice(0, limit)
          .map((row) =>
            picked === null
              ? { ...row }
              : Object.fromEntries(picked.map((name) => [name, row[name]])),
          );
        const reply = failed
          ? {
              data: null,
              error: { message: "SYNTHETIC SECRET ROW TEXT" },
              count: null,
            }
          : {
              data: single ? (data[0] ?? null) : data,
              error: null,
              count: counted && !options.countless ? matching.length : null,
            };

        requests.push({
          table,
          columns,
          filters,
          counted,
          wave,
          rows: failed ? 0 : data.length,
          bytes: JSON.stringify(reply.data).length,
        });

        return new Promise((resolve) =>
          setTimeout(() => {
            answeredWave = Math.max(answeredWave, wave);
            resolve(reply);
          }, 0),
        ).then(onDone, onFailed);
      },
    };
    return builder;
  }

  return {
    client: { from } as unknown as SupabaseClient,
    requests,
    /** Round trips made one after another: the longest chain of waits. */
    serialRoundTrips: () => Math.max(0, ...requests.map(({ wave }) => wave)),
    rowsRead: () => requests.reduce((sum, { rows }) => sum + rows, 0),
    bytesRead: () => requests.reduce((sum, { bytes }) => sum + bytes, 0),
  };
}
