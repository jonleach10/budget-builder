import type { PGlite } from "@electric-sql/pglite";
import type { SupabaseClient } from "@supabase/supabase-js";
import { commitAs, OWNER, withMfa, type Session } from "./harness";

type SelectOptions = { count?: "exact"; head?: boolean };

export type ApiReadOptions = {
  /** The API's own cap on the rows in one reply, whatever range is asked for. */
  maxRows?: number;
  /** Runs before each request is answered, such as to save a row mid-read. */
  beforeReply?: (request: { table: string; head: boolean }) => Promise<void>;
};

/**
 * Answers whole-table reads from the real tables, as this session, the way
 * Supabase's API does: Postgres writes the rows as JSON, so dates, times and
 * bigints come back in the API's own form. It pages, orders and counts for
 * real, and a failed request comes back as a reply.
 */
export function apiReads(
  db: PGlite,
  session: Session = withMfa(OWNER),
  { maxRows = 1000, beforeReply }: ApiReadOptions = {},
): SupabaseClient {
  function from(table: string) {
    const orders: string[] = [];
    let columns = "";
    let options: SelectOptions = {};
    let first = 0;
    let last = Number.MAX_SAFE_INTEGER;

    async function reply() {
      const head = options.head === true;
      await beforeReply?.({ table, head });
      try {
        return await commitAs(db, session, async (tx) => {
          const { rows: counted } = await tx.query<{ total: number }>(
            `select count(*)::int as total from public.${table}`,
          );
          const count = options.count === "exact" ? counted[0].total : null;
          if (head) return { data: null, error: null, count };

          const orderBy = orders.length > 0 ? `order by ${orders.join(", ")}` : "";
          const { rows } = await tx.query<{ row: unknown }>(
            `select to_jsonb(page) as row
             from (
               select ${columns} from public.${table} ${orderBy}
               limit ${Math.min(last - first + 1, maxRows)} offset ${first}
             ) as page`,
          );
          return { data: rows.map(({ row }) => row), error: null, count };
        });
      } catch (error) {
        return { data: null, error, count: null };
      }
    }

    const builder = {
      select(list: string, selectOptions: SelectOptions = {}) {
        columns = list;
        options = selectOptions;
        return builder;
      },
      order(column: string) {
        orders.push(column);
        return builder;
      },
      range(start: number, end: number) {
        first = start;
        last = end;
        return builder;
      },
      then(
        onDone: (value: unknown) => unknown,
        onFailed?: (reason: unknown) => unknown,
      ) {
        return reply().then(onDone, onFailed);
      },
    };
    return builder;
  }

  return { from } as unknown as SupabaseClient;
}
