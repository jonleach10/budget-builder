import type { SupabaseClient } from "@supabase/supabase-js";
import { vi } from "vitest";
import type { StoredCounts } from "../prepareImport";
import type { RoundTripNetwork } from "./roundTrips";

const SERVER_LIMIT = 1000;

type Row = Record<string, unknown>;

type Reply = { data: unknown; error: unknown };

type Table = "accounts" | "categories" | "fx_rates" | "rules" | "transactions";

export type FakeImportData = Partial<Record<Table, readonly Row[]>> & {
  /** A table whose reads fail, the way a failed request does. */
  failingTable?: Table;
  rpcReply?: Reply;
  /** Makes every request wait for a round of this network, to count round trips. */
  network?: RoundTripNetwork;
};

const STORED: StoredCounts = { new: 0, skipped: 0, possible_duplicates: 0 };

/**
 * Behaves as Supabase's API does for the calls an import makes: no request
 * returns more than the server limit, and a failure comes back as a reply
 * rather than a thrown error. A failure's text is meant to look like a database
 * error that quotes a row, so a test can show it never reaches the screen.
 */
export function fakeImportClient(data: FakeImportData = {}) {
  const { network } = data;

  function afterRoundTrip(label: string, reply: Reply): Promise<Reply> {
    if (network === undefined) return Promise.resolve(reply);
    return network.request(label).then(() => reply);
  }

  const rpc = vi.fn(
    (name: string): Promise<Reply> =>
      afterRoundTrip(name, data.rpcReply ?? { data: STORED, error: null }),
  );

  function from(table: Table) {
    const filters: ((row: Row) => boolean)[] = [];
    const filteredOn: string[] = [];
    let first = 0;
    let last = Number.MAX_SAFE_INTEGER;

    function keep(column: string, test: (row: Row) => boolean) {
      filters.push(test);
      if (!filteredOn.includes(column)) filteredOn.push(column);
      return builder;
    }

    function label(): string {
      const page = first === 0 ? "" : ` from ${first}`;
      const on = filteredOn.length === 0 ? "" : ` by ${filteredOn.join(", ")}`;
      return `${table}${on}${page}`;
    }

    const builder = {
      select: () => builder,
      eq: (column: string, value: string) =>
        keep(column, (row) => row[column] === value),
      gte: (column: string, value: string) =>
        keep(column, (row) => String(row[column]) >= value),
      lte: (column: string, value: string) =>
        keep(column, (row) => String(row[column]) <= value),
      /** Takes `column.eq.value` alone, the one form an import sends. */
      or(list: string) {
        const wanted = list.split(",").map((filter) => filter.split(".eq."));
        return keep(
          wanted.map(([column]) => column).join(" or "),
          (row) => wanted.some(([column, value]) => row[column] === value),
        );
      },
      order: () => builder,
      range(start: number, end: number) {
        first = start;
        last = end;
        return builder;
      },
      then(
        onDone: (reply: Reply) => unknown,
        onFailed: (reason: unknown) => unknown,
      ) {
        const rows = data[table] ?? [];
        const reply: Reply =
          data.failingTable === table
            ? { data: null, error: { message: "SYNTHETIC SECRET ROW TEXT" } }
            : {
                data: rows
                  .filter((row) => filters.every((test) => test(row)))
                  .slice(first, Math.min(last + 1, first + SERVER_LIMIT)),
                error: null,
              };
        return afterRoundTrip(label(), reply).then(onDone, onFailed);
      },
    };
    return builder;
  }

  return { client: { from, rpc } as unknown as SupabaseClient, rpc };
}
