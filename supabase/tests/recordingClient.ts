import type { SupabaseClient } from "@supabase/supabase-js";

/** One request the app made: what it asked for, which round it ran in, and its rows. */
export type RecordedRequest = {
  table: string;
  calls: string[];
  /** 1 for a request that waited on nothing, 2 for one that waited on a round 1 reply, and so on. */
  round: number;
  rows: number;
};

type Reply = { data: unknown; error: unknown };
type Builder = Record<string | symbol, unknown> & PromiseLike<Reply>;

/**
 * Wraps a client so every request is written down with the round it ran in. A
 * reply lands a macrotask late, so requests started together, as Promise.all
 * starts them, all start before any of them lands and share a round. The
 * rounds are the serial round trips: what a slow network multiplies.
 */
export function recordingClient(inner: SupabaseClient) {
  const requests: RecordedRequest[] = [];
  let landed = 0;

  function track<Result>(
    table: string,
    calls: string[],
    ask: () => PromiseLike<Result>,
    rowsOf: (result: Result) => number,
  ): Promise<Result> {
    const request: RecordedRequest = { table, calls, round: landed + 1, rows: 0 };
    requests.push(request);
    return Promise.resolve(ask()).then(async (result) => {
      await new Promise((resolve) => setTimeout(resolve, 0));
      landed = Math.max(landed, request.round);
      request.rows = rowsOf(result);
      return result;
    });
  }

  function wrap(table: string, target: Builder, calls: string[]): Builder {
    const proxy: Builder = new Proxy(target, {
      get(builder, name) {
        if (name === "then") {
          return (onDone: (reply: Reply) => unknown, onFailed?: (reason: unknown) => unknown) =>
            track(
              table,
              calls,
              () => builder as PromiseLike<Reply>,
              ({ data }) => (Array.isArray(data) ? data.length : data ? 1 : 0),
            ).then(onDone, onFailed);
        }
        const value = builder[name];
        if (typeof value !== "function") return value;
        return (...args: unknown[]) => {
          calls.push(`${String(name)}(${args.map((arg) => JSON.stringify(arg)).join(", ")})`);
          (value as (...given: unknown[]) => unknown).apply(builder, args);
          return proxy;
        };
      },
    }) as Builder;
    return proxy;
  }

  const client = {
    from: (table: string) => wrap(table, inner.from(table) as unknown as Builder, []),
    rpc: inner.rpc.bind(inner),
  } as unknown as SupabaseClient;

  return {
    client,
    requests,
    /** A request the client can't make itself, such as the settings read, in the same rounds. */
    simulate<Result>(table: string, result: Result): Promise<Result> {
      return track(table, ["simulated"], () => Promise.resolve(result), () => 1);
    },
    /** The serial round trips so far. */
    rounds: () => Math.max(0, ...requests.map(({ round }) => round)),
    reset() {
      requests.length = 0;
      landed = 0;
    },
  };
}
