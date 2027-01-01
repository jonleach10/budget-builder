import type { PGlite, Transaction } from "@electric-sql/pglite";
import type { SupabaseClient } from "@supabase/supabase-js";
import { commitAs, OWNER, withMfa, type Session } from "./harness";

// PGlite turns a date into a Date object. Supabase's API sends it as text.
const DATE_TYPE = 1082;

type Reply = { data: unknown; error: unknown };
type Row = Readonly<Record<string, unknown>>;

/**
 * `name:table!foreign_key(columns)`: how the API is asked for the row a key points
 * at, or, when the key is on the other table, for the list of rows that point here.
 * With `!inner` after the key, a filter on the joined row picks this table's rows too.
 */
const JOINED_ROW = /(\w+):(\w+)!(\w+)(!inner)?\(([^)]*)\)/g;

/** Filters on joined rows, by the name each is joined under. */
type JoinedFilters = Readonly<Record<string, readonly string[]>>;

/**
 * Turns each joined row or list in a select list into a subquery on the columns its
 * foreign key has in the real schema, so a key that isn't there fails the read. For
 * each `!inner` one it also gives the condition that picks this table's rows.
 */
async function withJoinedRows(
  tx: Transaction,
  table: string,
  columns: string,
  filters: JoinedFilters,
): Promise<{ list: string; conditions: string[] }> {
  let list = columns;
  const conditions: string[] = [];
  for (const [asked, name, other, key, inner, wanted] of columns.matchAll(JOINED_ROW)) {
    const { rows } = await tx.query<{ is_list: boolean; same: string }>(
      `select key_is_theirs as is_list,
         string_agg(
           case when key_is_theirs
             then format('joined.%I = %I.%I', near.attname, $2::text, far.attname)
             else format('joined.%I = %I.%I', far.attname, $2::text, near.attname)
           end, ' and ') as same
       from pg_constraint
       cross join lateral (select conrelid = ('public.' || $3::text)::regclass) as side (key_is_theirs)
       cross join lateral unnest(conkey, confkey) as pair (near_column, far_column)
       join pg_attribute as near on near.attrelid = conrelid and near.attnum = pair.near_column
       join pg_attribute as far on far.attrelid = confrelid and far.attnum = pair.far_column
       where contype = 'f' and conname = $1
         and (conrelid, confrelid) in (
           (('public.' || $2::text)::regclass, ('public.' || $3::text)::regclass),
           (('public.' || $3::text)::regclass, ('public.' || $2::text)::regclass)
         )
       group by key_is_theirs`,
      [key, table, other],
    );
    if (rows.length !== 1) throw new Error("No such foreign key");
    const [{ is_list: isList, same }] = rows;
    const reply = isList ? "coalesce(jsonb_agg(found), '[]')" : "to_jsonb(found)";
    list = list.replace(
      asked,
      `(select ${reply} from (
         select ${wanted} from public.${other} as joined where ${same}
       ) as found) as ${name}`,
    );
    if (inner !== undefined) {
      const matches = [same, ...(filters[name] ?? [])].join(" and ");
      conditions.push(`exists (select 1 from public.${other} as joined where ${matches})`);
    }
  }
  return { list, conditions };
}

/**
 * Answers the calls the app makes from the real tables and functions, as this
 * session. Each call is its own transaction, as each API request is, and a
 * failed one comes back as a reply. An update sets only the columns it's given,
 * as Supabase's API does, so column grants and triggers see what the app sends.
 */
export function databaseClient(
  db: PGlite,
  session: Session = withMfa(OWNER),
): SupabaseClient {
  async function ask(work: (tx: Transaction) => Promise<unknown>): Promise<Reply> {
    try {
      return { data: await commitAs(db, session, work), error: null };
    } catch (error) {
      return { data: null, error };
    }
  }

  function from(table: string) {
    let columns = "";
    let changes: Readonly<Record<string, unknown>> | null = null;
    let insert: Readonly<Record<string, unknown>> | null = null;
    let remove = false;
    let upsert: { rows: readonly Row[]; onConflict: string; ignoreDuplicates?: boolean } | null = null;
    let single = false;
    const conditions: string[] = [];
    const joinedFilters: Record<string, string[]> = {};
    const values: unknown[] = [];
    const orders: string[] = [];
    let page = "";

    /** A filter on a joined row names it first, such as `account.is_savings`. */
    function keep(column: string, operator: string, value: string) {
      values.push(value);
      const test = `::text ${operator} $${values.length}`;
      const [joined, joinedColumn] = column.split(".");
      if (joinedColumn === undefined) {
        conditions.push(`${column}${test}`);
      } else {
        (joinedFilters[joined] ??= []).push(`joined.${joinedColumn}${test}`);
      }
      return builder;
    }

    function placeholders(row: Readonly<Record<string, unknown>>): string[] {
      return Object.values(row).map((value) => {
        values.push(value);
        return `$${values.length}`;
      });
    }

    function statement(): string {
      const where = conditions.length ? `where ${conditions.join(" and ")}` : "";
      const returning = columns === "" ? "" : `returning ${columns}`;
      if (insert !== null) {
        return `insert into public.${table} (${Object.keys(insert).join(", ")})
          values (${placeholders(insert).join(", ")}) ${returning}`;
      }
      if (upsert !== null) {
        const named = Object.keys(upsert.rows[0]);
        values.push(JSON.stringify(upsert.rows));
        const change = upsert.ignoreDuplicates
          ? "nothing"
          : `update set ${named.map((column) => `${column} = excluded.${column}`).join(", ")}`;
        return `insert into public.${table} (${named.join(", ")})
          select ${named.join(", ")} from jsonb_populate_recordset(null::public.${table}, $${values.length})
          on conflict (${upsert.onConflict}) do ${change} ${returning}`;
      }
      if (remove) return `delete from public.${table} ${where} ${returning}`;
      if (changes === null) {
        const order = orders.length ? `order by ${orders.join(", ")}` : "";
        return `select ${columns} from public.${table} ${where} ${order} ${page}`;
      }
      const assignments = Object.entries(changes).map(([column, value]) => {
        values.push(value);
        return `${column} = $${values.length}`;
      });
      return `update public.${table} set ${assignments.join(", ")} ${where}
        ${returning}`;
    }

    const builder = {
      select(list: string) {
        columns = list;
        return builder;
      },
      update(patch: Readonly<Record<string, unknown>>) {
        changes = patch;
        return builder;
      },
      upsert(rows: readonly Row[], options: { onConflict: string; ignoreDuplicates?: boolean }) {
        upsert = { rows, ...options };
        return builder;
      },
      insert(row: Readonly<Record<string, unknown>>) {
        insert = row;
        return builder;
      },
      delete() {
        remove = true;
        return builder;
      },
      /** As Supabase's API does, an error unless exactly one row comes back. */
      single() {
        single = true;
        return builder;
      },
      // Postgres writes a boolean as text the way String() does: true or false.
      eq: (column: string, value: string | boolean) => keep(column, "=", String(value)),
      gte: (column: string, value: string) => keep(column, ">=", value),
      lte: (column: string, value: string) => keep(column, "<=", value),
      lt: (column: string, value: string) => keep(column, "<", value),
      in(column: string, list: readonly string[]) {
        values.push(list);
        conditions.push(`${column}::text = any($${values.length}::text[])`);
        return builder;
      },
      /** The app only ever tests for null this way. */
      is(column: string) {
        conditions.push(`${column} is null`);
        return builder;
      },
      /**
       * Takes the forms the app sends: `column.eq.value`, `column.neq.value`,
       * `column.is.null`, `column.not.is.null`, and `and(...)` around a list of those.
       */
      or(filters: string) {
        function one(filter: string): string {
          const [column, operator, ...rest] = filter.split(".");
          const value = rest.join(".");
          if (operator === "is" && value === "null") return `${column} is null`;
          if (operator === "not" && value === "is.null") return `${column} is not null`;
          if (operator !== "eq" && operator !== "neq") {
            throw new Error(`Unsupported filter: ${operator}`);
          }
          values.push(value);
          return `${column}::text ${operator === "eq" ? "=" : "<>"} $${values.length}`;
        }
        // Splits at commas outside parentheses, as Supabase's API reads the list.
        function parts(list: string): string[] {
          const found: string[] = [];
          let depth = 0;
          let start = 0;
          for (let at = 0; at < list.length; at += 1) {
            if (list[at] === "(") depth += 1;
            if (list[at] === ")") depth -= 1;
            if (list[at] === "," && depth === 0) {
              found.push(list.slice(start, at));
              start = at + 1;
            }
          }
          return [...found, list.slice(start)];
        }
        const either = parts(filters).map((filter) =>
          filter.startsWith("and(") && filter.endsWith(")")
            ? `(${parts(filter.slice(4, -1)).map(one).join(" and ")})`
            : one(filter),
        );
        conditions.push(`(${either.join(" or ")})`);
        return builder;
      },
      limit(rows: number) {
        page = `limit ${rows}`;
        return builder;
      },
      order(column: string, { ascending = true }: { ascending?: boolean } = {}) {
        orders.push(`public.${table}.${column} ${ascending ? "asc" : "desc"}`);
        return builder;
      },
      range(first: number, last: number) {
        page = `limit ${last - first + 1} offset ${first}`;
        return builder;
      },
      then(onDone: (reply: Reply) => unknown) {
        return ask(async (tx) => {
          const joined = await withJoinedRows(tx, table, columns, joinedFilters);
          columns = joined.list;
          conditions.push(...joined.conditions);
          const read = await tx.query(statement(), values, {
            parsers: { [DATE_TYPE]: (value) => value },
          });
          if (!single) return read.rows;
          if (read.rows.length !== 1) throw new Error("Expected one row");
          return read.rows[0];
        }).then(onDone);
      },
    };
    return builder;
  }

  return {
    from,
    /** Text goes as it is, such as an ID. Anything else goes as JSON. */
    rpc: (name: string, args: Record<string, unknown>) =>
      ask(async (tx) => {
        const named = Object.keys(args).map((arg, index) => `${arg} => $${index + 1}`);
        const { rows } = await tx.query<{ reply: unknown }>(
          `select public.${name}(${named.join(", ")}) as reply`,
          Object.values(args).map((value) =>
            typeof value === "string" ? value : JSON.stringify(value),
          ),
        );
        return rows[0].reply;
      }),
  } as unknown as SupabaseClient;
}
