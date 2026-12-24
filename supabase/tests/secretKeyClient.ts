import type { PGlite } from "@electric-sql/pglite";
import type { SupabaseClient } from "@supabase/supabase-js";
import { commitAs, SECRET_KEY } from "./harness";

export type SecretKeyRequest = { table: string; action: "count" | "insert" };

type Row = Readonly<Record<string, unknown>>;

/**
 * Answers a restore's calls from the real tables, with the secret key's role,
 * the way Supabase's API does. Each insert is one request in its own
 * transaction, and Postgres reads its rows from JSON. A failed request comes
 * back as a reply. `beforeReply` runs first, and fails the request by throwing.
 */
export function secretKeyClient(
  db: PGlite,
  beforeReply: (request: SecretKeyRequest) => Promise<void> = async () => {},
): SupabaseClient {
  async function answer<Reply extends object>(
    request: SecretKeyRequest,
    work: () => Promise<Reply>,
  ) {
    try {
      await beforeReply(request);
      return { data: null, error: null, ...(await work()) };
    } catch (error) {
      return { data: null, count: null, error };
    }
  }

  function from(table: string) {
    return {
      select: (columns: string) => ({
        limit: () =>
          answer({ table, action: "count" }, () =>
            commitAs(db, SECRET_KEY, async (tx) => {
              await tx.query(`select ${columns} from public.${table} limit 0`);
              const { rows } = await tx.query<{ count: number }>(
                `select count(*)::int as count from public.${table}`,
              );
              return { data: [], count: rows[0].count };
            }),
          ),
      }),
      insert: (rows: readonly Row[]) =>
        answer({ table, action: "insert" }, () =>
          commitAs(db, SECRET_KEY, async (tx) => {
            const columns = Object.keys(rows[0]).join(", ");
            await tx.query(
              `insert into public.${table} (${columns})
               select ${columns} from jsonb_populate_recordset(null::public.${table}, $1::jsonb)`,
              [JSON.stringify(rows)],
            );
            return {};
          }),
        ),
    };
  }

  async function listUsers({ perPage }: { perPage: number }) {
    const { rows } = await db.query<{ id: string }>("select id from auth.users limit $1", [perPage]);
    return { data: { users: rows }, error: null };
  }

  return { from, auth: { admin: { listUsers } } } as unknown as SupabaseClient;
}
