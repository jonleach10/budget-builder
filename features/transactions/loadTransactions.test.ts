import { describe, expect, it, vi } from "vitest";
import {
  CURRENT,
  SEED,
  TEN_TIMES,
  screenTables,
} from "@/features/budget/__fixtures__/screenTables";
import { addMonths } from "@/features/budget/months";
import {
  toStoredTransaction,
  type StoredTransactionRow,
} from "@/features/import/storedTransactions";
import type { Countries } from "@/features/settings/countries";
import { withShownAccounts } from "@/features/settings/shownCountries";
import { recordingClient } from "@/lib/__fixtures__/recordingClient";
import { inPositionOrder } from "@/lib/ordering";
import { loadTransactionsScreen } from "./loadTransactions";
import { monthRange } from "./readTransactions";
import { buildTransactionsScreen } from "./transactionsScreenData";

const session = vi.hoisted(() => ({ client: null as unknown }));

vi.mock("@/features/auth/requireSession", () => ({
  serverClient: async () => session.client,
}));

const SERVER_LIMIT = 1000;

const ACCOUNTS = [
  { id: "acct-1", name: "Joint Checking", country: "US" },
  { id: "acct-de", name: "Girokonto", country: "DE" },
];
const CATEGORIES = [{ id: "cat-groceries", name: "Groceries", position: 0 }];

function storedRow(
  id: string,
  posted_on = "2026-10-05",
  account_id = "acct-1",
): StoredTransactionRow {
  return {
    id,
    account_id,
    fingerprint: `fingerprint-${id}`,
    posted_on,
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
    type: "spending",
    category_id: "cat-groceries",
    category_source: "manual",
    suggested_category_id: null,
    note: null,
    hidden: false,
    possible_duplicate: false,
    transfer_pair_id: null,
  };
}

/** Behaves as Supabase's API does: no reply holds more than the server limit. */
function fakeClient(rows: readonly StoredTransactionRow[], failing = false) {
  function listReply(data: unknown) {
    return {
      select: () =>
        Promise.resolve(
          failing
            ? { data: null, error: { message: "SYNTHETIC SECRET ROW TEXT" } }
            : { data, error: null },
        ),
    };
  }

  function table(rows: readonly StoredTransactionRow[]) {
    const tests: ((row: StoredTransactionRow) => boolean)[] = [];
    let first = 0;
    let last = rows.length;

    const builder = {
      select: () => builder,
      gte(_column: "posted_on", value: string) {
        tests.push((row) => row.posted_on >= value);
        return builder;
      },
      eq(column: "type", value: string) {
        tests.push((row) => row[column] === value);
        return builder;
      },
      lte(_column: "posted_on", value: string) {
        tests.push((row) => row.posted_on <= value);
        return builder;
      },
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
        const reply = {
          data: rows
            .filter((row) => tests.every((test) => test(row)))
            .slice(first, Math.min(last + 1, first + SERVER_LIMIT)),
          error: null,
        };
        return Promise.resolve(reply).then(onDone, onFailed);
      },
    };
    return builder;
  }

  return {
    from(name: string) {
      if (name === "accounts") return listReply(ACCOUNTS);
      if (name === "categories") return listReply(CATEGORIES);
      return table(name === "transactions" ? rows : []);
    },
  };
}

describe("monthRange", () => {
  it("covers a month from its first day to its last", () => {
    expect(monthRange("2026-10")).toEqual({
      from: "2026-10-01",
      to: "2026-10-31",
    });
  });

  it("handles a leap February", () => {
    expect(monthRange("2028-02").to).toBe("2028-02-29");
  });

  it("handles December, which ends a year", () => {
    expect(monthRange("2026-12").to).toBe("2026-12-31");
  });
});

describe("loadTransactionsScreen", () => {
  it("reads past one page of results", async () => {
    session.client = fakeClient(
      Array.from({ length: SERVER_LIMIT + 200 }, (_, index) =>
        storedRow(`row-${index}`),
      ),
    );

    const screen = await loadTransactionsScreen("2026-10", "us-and-germany");

    expect(screen?.lines).toHaveLength(SERVER_LIMIT + 200);
  });

  it("reads only the month asked for, including its first and last day", async () => {
    session.client = fakeClient([
      storedRow("before", "2026-09-30"),
      storedRow("first", "2026-10-01"),
      storedRow("last", "2026-10-31"),
      storedRow("after", "2026-11-01"),
    ]);

    const screen = await loadTransactionsScreen("2026-10", "us-and-germany");

    expect(screen?.lines.map(({ id }) => id)).toEqual(["last", "first"]);
  });

  it("gives the accounts and categories for the filters", async () => {
    session.client = fakeClient([]);

    expect(await loadTransactionsScreen("2026-10", "us-and-germany")).toEqual({
      lines: [],
      accounts: [
        { id: "acct-de", name: "Girokonto" },
        { id: "acct-1", name: "Joint Checking" },
      ],
      categories: [{ id: "cat-groceries", name: "Groceries" }],
    });
  });

  it("shows German accounts and their rows with US and Germany", async () => {
    session.client = fakeClient([
      storedRow("us-row"),
      storedRow("de-row", "2026-10-06", "acct-de"),
    ]);

    const screen = await loadTransactionsScreen("2026-10", "us-and-germany");

    expect(screen?.lines.map(({ id }) => id)).toEqual(["de-row", "us-row"]);
  });

  it("leaves German accounts and their rows out with US Only, from the list and the filter", async () => {
    session.client = fakeClient([
      storedRow("us-row"),
      storedRow("de-row", "2026-10-06", "acct-de"),
    ]);

    const screen = await loadTransactionsScreen("2026-10", "us-only");

    expect(screen?.lines.map(({ id }) => id)).toEqual(["us-row"]);
    expect(screen?.accounts).toEqual([{ id: "acct-1", name: "Joint Checking" }]);
  });

  it("gives null when a read fails, so the screen never claims the month is empty", async () => {
    session.client = fakeClient([storedRow("row-1")], true);

    expect(await loadTransactionsScreen("2026-10", "us-and-germany")).toBeNull();
  });
});

describe("loadTransactionsScreen's reads", () => {
  /** The loader as it was before: every stored column, through toStoredTransaction. */
  function before(tables: ReturnType<typeof screenTables>, month: string, countries: Countries) {
    const { from, to } = monthRange(month);
    return buildTransactionsScreen(
      withShownAccounts(
        {
          rows: (tables.transactions as unknown as StoredTransactionRow[])
            .filter((row) => row.posted_on >= from && row.posted_on <= to)
            .sort((a, b) => (a.id < b.id ? -1 : 1))
            .map(toStoredTransaction),
          accounts: tables.accounts.map(({ id, name, country }) => ({ id, name, country })),
          categories: inPositionOrder(tables.categories),
          links: [],
          splitShops: new Set<string>(),
        },
        countries,
      ),
    );
  }

  it.each([
    ["the seed", screenTables(SEED)],
    ["ten times the seed", screenTables(TEN_TIMES)],
  ])("give what reading every column gave, for %s", async (_name, tables) => {
    for (const countries of ["us-only", "us-and-germany"] as const) {
      for (const month of [CURRENT, addMonths(CURRENT, -1), addMonths(CURRENT, -3), "2020-01"]) {
        const recording = recordingClient(tables);
        session.client = recording.client;
        const screen = await loadTransactionsScreen(month, countries);
        expect(screen, `${countries} ${month}`).toEqual(before(tables, month, countries));
        expect(recording.serialRoundTrips()).toBe(1);
      }
    }
  });

  it("leaves out the columns the list doesn't show", async () => {
    const recording = recordingClient(screenTables(SEED));
    session.client = recording.client;

    await loadTransactionsScreen(CURRENT, "us-and-germany");

    const [read] = recording.requests.filter(({ table }) => table === "transactions");
    expect(read.columns).not.toMatch(/fingerprint|balance|suggested|transfer_number|possible_duplicate/);
  });
});
