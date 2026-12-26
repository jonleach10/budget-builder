import type { SupabaseClient } from "@supabase/supabase-js";

export type CannedReply = { data?: unknown; count?: number | null; error?: unknown };

/** A refused request, whose text quotes a made-up row as Postgres would. */
export const REFUSED = {
  data: null,
  count: null,
  error: {
    code: "XX000",
    message: "refused for SAMPLE REWE 12.50",
    details: "Failing row contains (SAMPLE REWE, 12.50).",
    hint: "SAMPLE REWE",
  },
} satisfies CannedReply;

/** The same refusal, with Postgres's code for a value that's already stored. */
export const DUPLICATE = {
  ...REFUSED,
  error: { ...REFUSED.error, code: "23505" },
} satisfies CannedReply;

/** Gives every request this reply, whatever it asks for. */
export function replyingClient(reply: CannedReply): SupabaseClient {
  const query: unknown = new Proxy(
    {},
    {
      get: (_target, name) =>
        name === "then"
          ? (onDone: (value: unknown) => unknown) =>
              Promise.resolve({ data: null, count: null, error: null, ...reply }).then(onDone)
          : () => query,
    },
  );
  return { from: () => query, rpc: () => query } as unknown as SupabaseClient;
}
