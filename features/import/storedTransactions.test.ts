import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { expectReports } from "@/features/monitoring/__fixtures__/expectReports";
import { recordingClient } from "@/lib/__fixtures__/recordingClient";
import { REFUSED, replyingClient } from "@/lib/__fixtures__/replyingClient";
import { ReadRowsError } from "@/lib/readAllRows";
import {
  hasStoredRows,
  OPEN_IN_REVIEW,
  readConfirmedRows,
  readReviewRows,
  readReviewRowsById,
  readStoredTransactions,
  REVIEW_COLUMNS,
  STORED_COLUMNS,
  type StoredTransactionRow,
} from "./storedTransactions";

const SERVER_LIMIT = 1000;

type Column = keyof StoredTransactionRow;

function storedRow(
  overrides: Partial<StoredTransactionRow> = {},
): StoredTransactionRow {
  return {
    id: "row-1",
    account_id: "acct-1",
    fingerprint: "fingerprint-1",
    posted_on: "2026-10-05",
    purchased_on: null,
    amount_minor: -1199,
    currency: "USD",
    description: "SYNTHETIC SHOP",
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
    base_amount_minor: -1199,
    base_currency: "USD",
    type: null,
    category_id: null,
    category_source: null,
    suggested_category_id: null,
    note: null,
    hidden: false,
    possible_duplicate: false,
    transfer_pair_id: null,
    ...overrides,
  };
}

/**
 * Behaves as Supabase's API does: no request returns more than the server
 * limit, whatever range is asked for.
 */
function fakeClient(rows: readonly StoredTransactionRow[], failingRequest = 0) {
  let requests = 0;

  function from() {
    const filters: ((row: StoredTransactionRow) => boolean)[] = [];
    let first = 0;
    let last = rows.length;

    function keep(test: (row: StoredTransactionRow) => boolean) {
      filters.push(test);
      return builder;
    }

    const builder = {
      select: () => builder,
      gte: (column: Column, value: string) =>
        keep((row) => String(row[column]) >= value),
      lte: (column: Column, value: string) =>
        keep((row) => String(row[column]) <= value),
      eq: (column: Column, value: string) =>
        keep((row) => row[column] === value),
      order: () => builder,
      range(start: number, end: number) {
        first = start;
        last = end;
        return builder;
      },
      then(
        onDone: (reply: unknown) => unknown,
        onFailed: (reason: unknown) => unknown,
      ) {
        requests += 1;
        const reply =
          requests === failingRequest
            ? { data: null, error: { message: "SYNTHETIC SECRET ROW TEXT" } }
            : {
                data: rows
                  .filter((row) => filters.every((test) => test(row)))
                  .slice(first, Math.min(last + 1, first + SERVER_LIMIT)),
                error: null,
              };
        return Promise.resolve(reply).then(onDone, onFailed);
      },
    };
    return builder;
  }

  return { from } as unknown as SupabaseClient;
}

function manyRows(count: number): StoredTransactionRow[] {
  return Array.from({ length: count }, (_, index) =>
    storedRow({ id: `row-${index}`, fingerprint: `fingerprint-${index}` }),
  );
}

describe("readStoredTransactions", () => {
  it("gives a stored row back as a Transaction with its review state", async () => {
    const row = storedRow({
      purchased_on: "2026-10-03",
      amount_minor: -5420,
      currency: "USD",
      purpose: "SYNTHETIC PURPOSE",
      original_amount_minor: 5000,
      original_currency: "EUR",
      original_rate: "1.084",
      bank_type: "DEBIT_CARD",
      bank_category: "Shopping",
      ppd_id: "PPD0001",
      ordering_party_id: "ORDER0001",
      transfer_number: "T0001",
      balance_minor: 120000,
      base_amount_minor: -5420,
      type: "spending",
      category_id: "cat-1",
      category_source: "manual",
      suggested_category_id: "cat-2",
      note: "SYNTHETIC LABEL",
      hidden: true,
      possible_duplicate: true,
      transfer_pair_id: "pair-1",
    });

    await expect(
      readStoredTransactions(fakeClient([row])),
    ).resolves.toStrictEqual([
      {
        id: "row-1",
        accountId: "acct-1",
        fingerprint: "fingerprint-1",
        postedOn: "2026-10-05",
        purchasedOn: "2026-10-03",
        amount: { minor: -5420, currency: "USD" },
        description: "SYNTHETIC SHOP",
        purpose: "SYNTHETIC PURPOSE",
        original: {
          amount: { minor: 5000, currency: "EUR" },
          rate: "1.084",
        },
        bankType: "DEBIT_CARD",
        bankCategory: "Shopping",
        ppdId: "PPD0001",
        orderingPartyId: "ORDER0001",
        transferNumber: "T0001",
        balance: { minor: 120000, currency: "USD" },
        base: { minor: -5420, currency: "USD" },
        type: "spending",
        categoryId: "cat-1",
        categorySource: "manual",
        suggestedCategoryId: "cat-2",
        note: "SYNTHETIC LABEL",
        hidden: true,
        possibleDuplicate: true,
        transferPairId: "pair-1",
      },
    ]);
  });

  it("leaves out bank fields the row doesn't have", async () => {
    const [transaction] = await readStoredTransactions(
      fakeClient([storedRow()]),
    );

    expect(transaction.purpose).toBeUndefined();
    expect(transaction.original).toBeUndefined();
    expect(transaction.balance).toBeUndefined();
    expect(transaction.ppdId).toBeUndefined();
  });

  it("keeps a foreign row's base amount apart from its own amount", async () => {
    const [transaction] = await readStoredTransactions(
      fakeClient([
        storedRow({
          amount_minor: -1200,
          currency: "EUR",
          base_amount_minor: -1314,
          base_currency: "USD",
        }),
      ]),
    );

    expect(transaction.amount).toEqual({ minor: -1200, currency: "EUR" });
    expect(transaction.base).toEqual({ minor: -1314, currency: "USD" });
  });

  it("keeps a balance of zero", async () => {
    const [transaction] = await readStoredTransactions(
      fakeClient([storedRow({ balance_minor: 0 })]),
    );

    expect(transaction.balance).toEqual({ minor: 0, currency: "USD" });
  });

  it("keeps an original amount that has no rate", async () => {
    const [transaction] = await readStoredTransactions(
      fakeClient([
        storedRow({ original_amount_minor: 5000, original_currency: "EUR" }),
      ]),
    );

    expect(transaction.original).toEqual({
      amount: { minor: 5000, currency: "EUR" },
    });
  });

  it("reads past one page of results", async () => {
    const stored = await readStoredTransactions(fakeClient(manyRows(1500)));

    expect(stored).toHaveLength(1500);
    expect(stored[1499].id).toBe("row-1499");
  });

  it("gives no partial result and no row text when a page fails", async () => {
    const failure = await readStoredTransactions(
      fakeClient(manyRows(1500), 2),
    ).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(ReadRowsError);
    expect(String(failure)).not.toContain("SYNTHETIC");
  });

  describe("narrowing", () => {
    const rows = [
      storedRow({ id: "before", posted_on: "2026-09-30" }),
      storedRow({
        id: "first-day",
        posted_on: "2026-10-01",
        category_source: "manual",
      }),
      storedRow({
        id: "last-day",
        posted_on: "2026-10-31",
        category_source: "rule",
      }),
      storedRow({
        id: "after",
        posted_on: "2026-11-01",
        category_source: "manual",
      }),
    ];
    const client = fakeClient(rows);

    async function idsOf(
      filter: Parameters<typeof readStoredTransactions>[1],
    ): Promise<string[]> {
      const stored = await readStoredTransactions(client, filter);
      return stored.map(({ id }) => id);
    }

    it("reads every row when nothing narrows it", async () => {
      await expect(idsOf({})).resolves.toEqual([
        "before",
        "first-day",
        "last-day",
        "after",
      ]);
    });

    it("includes both ends of a date range", async () => {
      await expect(
        idsOf({ from: "2026-10-01", to: "2026-10-31" }),
      ).resolves.toEqual(["first-day", "last-day"]);
    });

    it("takes a range open at one end", async () => {
      await expect(idsOf({ from: "2026-10-31" })).resolves.toEqual([
        "last-day",
        "after",
      ]);
      await expect(idsOf({ to: "2026-10-01" })).resolves.toEqual([
        "before",
        "first-day",
      ]);
    });

    it("reads only rows with a manual source", async () => {
      await expect(idsOf({ manualOnly: true })).resolves.toEqual([
        "first-day",
        "after",
      ]);
    });

    it("applies a date range and manual source together", async () => {
      await expect(
        idsOf({ to: "2026-10-31", manualOnly: true }),
      ).resolves.toEqual(["first-day"]);
    });
  });
});

/** Writes down each request's calls and answers with the rows given. */
function callRecorder(reply: (calls: string[]) => unknown[] = () => []) {
  const requests: string[][] = [];
  function from(table: string) {
    const calls = [`from(${table})`];
    const builder = new Proxy(
      {},
      {
        get(_target, name) {
          if (name === "then") {
            requests.push(calls);
            return (onDone: (value: unknown) => unknown) =>
              Promise.resolve({ data: reply(calls), error: null }).then(onDone);
          }
          return (...args: unknown[]) => {
            calls.push(`${String(name)}(${args.map((arg) => JSON.stringify(arg)).join(", ")})`);
            return builder;
          };
        },
      },
    );
    return builder;
  }
  return { client: { from } as unknown as SupabaseClient, requests };
}

const uuid = (index: number) => `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`;

describe("Review's reads", () => {
  it("leave out only the purchase date, balance and rate", () => {
    const columns = REVIEW_COLUMNS.split(", ");

    expect(STORED_COLUMNS.split(", ").filter((column) => !columns.includes(column))).toEqual([
      "purchased_on",
      "original_rate",
      "balance_minor",
    ]);
    expect(columns).toHaveLength(25);
  });

  it("ask for the open rows with one filter list", async () => {
    const { client, requests } = callRecorder();

    await readReviewRows(client);

    expect(OPEN_IN_REVIEW).toBe(
      "type.is.null,and(type.eq.spending,category_id.is.null)," +
        "and(type.eq.transfer,transfer_pair_id.is.null),possible_duplicate.eq.true",
    );
    const page = (count: string, from: number) => [
      "from(transactions)",
      `select(${JSON.stringify(REVIEW_COLUMNS)}, ${count})`,
      'eq("hidden", false)',
      `or(${JSON.stringify(OPEN_IN_REVIEW)})`,
      'order("id")',
      `range(${from}, ${from + 999})`,
    ];
    // The counted first page, and the next four asked for with it.
    expect(requests).toEqual([
      page('{"count":"exact"}', 0),
      page("{}", 1000),
      page("{}", 2000),
      page("{}", 3000),
      page("{}", 4000),
    ]);
  });

  it("read up to five pages of open rows in one round trip, as Review has at ten times the seed", async () => {
    const open = Array.from({ length: 4500 }, (_, index) =>
      storedRow({ id: uuid(index), fingerprint: `fingerprint-${index}` }),
    );
    const recorder = recordingClient({ transactions: open });
    // Every row here is open, so the filter list can pass them all.
    const client = {
      from(table: string) {
        const query = recorder.client.from(table) as unknown as Record<string, unknown>;
        query.or = () => query;
        return query;
      },
    } as unknown as SupabaseClient;

    const rows = await readReviewRows(client);

    expect(rows.map(({ id }) => id)).toEqual(open.map(({ id }) => id));
    // Was 2: a counted page, then the other four.
    expect(recorder.serialRoundTrips()).toBe(1);
    expect(recorder.requests).toHaveLength(5);
  });

  it("read a review row as absent where Review never shows it", async () => {
    const { client } = callRecorder(() => [
      {
        ...storedRow({ purchased_on: "2026-10-01", balance_minor: 5, original_rate: "1.1" }),
        original_amount_minor: 500,
        original_currency: "EUR",
      },
    ]);

    const [row] = await readReviewRows(client);

    expect(row.purchasedOn).toBeUndefined();
    expect(row.balance).toBeUndefined();
    expect(row.original).toEqual({ amount: { minor: 500, currency: "EUR" } });
  });

  it("read rows by ID in batches of 100, all at once, leaving out what can't be an ID", async () => {
    const { client, requests } = callRecorder();
    const ids = Array.from({ length: 250 }, (_, index) => uuid(index));

    await readReviewRowsById(client, [...ids, "not-an-id", ids[0], ids[0].toUpperCase()]);

    expect(requests).toHaveLength(3);
    expect(requests.map((calls) => JSON.parse(calls[2].slice('in("id", '.length, -1)))).toEqual([
      ids.slice(0, 100),
      ids.slice(100, 200),
      ids.slice(200),
    ]);
  });

  it("name the read by ID when it fails, and nothing else", async () => {
    const id = "11111111-2222-4333-8444-555555555555";

    const failure = await readReviewRowsById(replyingClient(REFUSED), [id]).catch((error: unknown) => error);

    expect(failure).toMatchObject({ name: "ReadRowsError", code: "read-rows-by-id" });
    expectReports([failure], ["read-rows-by-id"]);
  });

  it("make no request for no IDs", async () => {
    const { client, requests } = callRecorder();

    await expect(readReviewRowsById(client, ["not-an-id"])).resolves.toEqual([]);
    expect(requests).toEqual([]);
  });

  it("read confirmed rows and split ones in six columns", async () => {
    const { client, requests } = callRecorder(() => [
      {
        account_id: "acct-1",
        description: "SYNTHETIC SHOP",
        ppd_id: null,
        ordering_party_id: "ORDER0001",
        category_id: "cat-1",
        type: "spending",
      },
    ]);

    await expect(readConfirmedRows(client)).resolves.toStrictEqual([
      {
        accountId: "acct-1",
        description: "SYNTHETIC SHOP",
        ppdId: undefined,
        orderingPartyId: "ORDER0001",
        categoryId: "cat-1",
        type: "spending",
      },
    ]);
    expect(requests[0].slice(1, 3)).toEqual([
      'select("account_id, description, ppd_id, ordering_party_id, category_id, type", {"count":"exact"})',
      'or("category_source.eq.manual,type.eq.split")',
    ]);
  });

  it("read confirmed rows past the first page at once", async () => {
    const confirmed = Array.from({ length: 4500 }, (_, index) => ({
      id: uuid(index),
      account_id: "acct-1",
      description: "SYNTHETIC SHOP",
      ppd_id: null,
      ordering_party_id: null,
      category_id: "cat-1",
      category_source: "manual",
      type: "spending",
    }));
    const recorder = recordingClient({ transactions: confirmed });

    await expect(readConfirmedRows(recorder.client)).resolves.toHaveLength(4500);
    expect(recorder.requests).toHaveLength(5);
    expect(recorder.serialRoundTrips()).toBe(2);
  });

  it("read up to three pages of confirmed rows in one round trip", async () => {
    const confirmed = Array.from({ length: 2500 }, (_, index) => ({
      id: uuid(index),
      account_id: "acct-1",
      description: "SYNTHETIC SHOP",
      ppd_id: null,
      ordering_party_id: null,
      category_id: "cat-1",
      category_source: "manual",
      type: "spending",
    }));
    const recorder = recordingClient({ transactions: confirmed });

    await expect(readConfirmedRows(recorder.client)).resolves.toHaveLength(2500);
    // Was 2: a counted page, then the rest.
    expect(recorder.serialRoundTrips()).toBe(1);
    expect(recorder.requests).toHaveLength(3);
  });

  it("ask whether any row is stored with one row at most", async () => {
    const { client, requests } = callRecorder((calls) =>
      calls.some((call) => call.startsWith("in(")) ? [] : [{ id: "row-1" }],
    );

    await expect(hasStoredRows(client, null)).resolves.toBe(true);
    await expect(hasStoredRows(client, ["acct-1"])).resolves.toBe(false);
    await expect(hasStoredRows(client, [])).resolves.toBe(false);
    expect(requests).toEqual([
      ["from(transactions)", 'select("id")', "limit(1)"],
      ["from(transactions)", 'select("id")', 'in("account_id", ["acct-1"])', "limit(1)"],
    ]);
  });
});
