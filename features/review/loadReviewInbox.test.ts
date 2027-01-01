import { describe, expect, it, vi } from "vitest";
import {
  TEACHES_CATEGORIES,
  type StoredTransactionRow,
} from "@/features/import/storedTransactions";
import { expectReports } from "@/features/monitoring/__fixtures__/expectReports";
import { takeReports } from "@/features/monitoring/__fixtures__/reportsByRoute";
import { DatabaseError } from "@/lib/databaseError";
import { loadReviewInbox } from "./loadReviewInbox";

const session = vi.hoisted(() => ({ client: null as unknown }));

vi.mock("@/features/auth/requireSession", () => ({
  serverClient: async () => session.client,
}));
vi.mock("@/features/monitoring/report", () => import("@/features/monitoring/__fixtures__/reportsByRoute"));

// One reply serves both account reads, so each row has every column either asks for.
const ACCOUNTS = [
  { id: "acct-1", name: "Joint Checking", country: "US", format: "chase-bank" },
  { id: "acct-2", name: "Joint Savings", country: "US", format: "chase-bank" },
  { id: "acct-de", name: "Girokonto", country: "DE", format: "commerzbank" },
];
const CATEGORIES = [{ id: "cat-groceries", name: "Groceries", position: 0 }];

function storedRow(
  id: string,
  posted_on: string,
  extra: Partial<StoredTransactionRow> = {},
): StoredTransactionRow {
  return {
    id,
    account_id: "acct-1",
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
    type: null,
    category_id: null,
    category_source: null,
    suggested_category_id: null,
    note: null,
    hidden: false,
    possible_duplicate: false,
    transfer_pair_id: null,
    ...extra,
  };
}

/**
 * Reads stored rows in one page, or fails with row text in the error. It keeps
 * `eq` and `in` filters, and the `or` list of the confirmed rows. It ignores the
 * open rows' list, because the inbox picks its own from whatever it's given. `failing`
 * can name one read: a table, or what tells apart the reads of transactions.
 */
function fakeClient(rows: readonly StoredTransactionRow[], failing: boolean | string = false) {
  const reply = (data: unknown, read: string) =>
    failing === true || failing === read
      ? { data: null, error: { message: "SYNTHETIC SECRET ROW TEXT" } }
      : { data, error: null };

  return {
    from(table: string) {
      if (table === "accounts" || table === "categories") {
        return {
          select: () =>
            Promise.resolve(reply(table === "accounts" ? ACCOUNTS : CATEGORIES, table)),
        };
      }
      const filters: ((row: StoredTransactionRow) => boolean)[] = [];
      let read = "confirmed rows";
      if (table === "reimbursement_links") {
        // No row is linked here. Which ones wait is in waitingReimbursements.test.ts.
        filters.push(() => false);
        read = "links";
      }
      const builder = {
        select: () => builder,
        eq(column: keyof StoredTransactionRow, value: unknown) {
          if (value === "reimbursement") read = "reimbursements";
          filters.push((row) => row[column] === value);
          return builder;
        },
        in(column: keyof StoredTransactionRow, values: readonly unknown[]) {
          filters.push((row) => values.includes(row[column]));
          return builder;
        },
        or(list: string) {
          if (list === TEACHES_CATEGORIES) {
            filters.push((row) => row.category_source === "manual" || row.type === "split");
          } else read = "open rows";
          return builder;
        },
        limit() {
          read = "any row";
          return builder;
        },
        order: () => builder,
        range: () => builder,
        then(onDone: (value: unknown) => unknown) {
          const kept = rows.filter((row) => filters.every((keep) => keep(row)));
          return Promise.resolve(reply(kept, read)).then(onDone);
        },
      };
      return builder;
    },
  };
}

describe("loadReviewInbox", () => {
  it("reads rows from every month, and learns from confirmed ones", async () => {
    session.client = fakeClient([
      storedRow("confirmed", "2025-03-02", {
        type: "spending",
        category_id: "cat-groceries",
        category_source: "manual",
      }),
      storedRow("open-old", "2025-11-30"),
      storedRow("open-new", "2026-10-05"),
    ]);

    const inbox = await loadReviewInbox("2026-11", "us-and-germany");

    expect(inbox?.left).toBe(2);
    expect(inbox?.groups[0].rows.map(({ id, date }) => [id, date])).toEqual([
      ["open-new", "Oct 5"],
      ["open-old", "Nov 30, 2025"],
    ]);
    expect(inbox?.groups[0].suggestion?.name).toBe("Groceries");
  });

  describe("with a split row", () => {
    const decided = { category_id: null, type: "split" };

    it("leaves it out, and suggests nothing for its shop's other rows", async () => {
      const confirmed = storedRow("confirmed", "2025-03-02", {
        type: "spending",
        category_id: "cat-groceries",
        category_source: "manual",
      });
      session.client = fakeClient([
        confirmed,
        storedRow("bill", "2026-09-05", decided),
        storedRow("open", "2026-10-05"),
      ]);

      const inbox = await loadReviewInbox("2026-11", "us-and-germany");

      expect(inbox?.left).toBe(1);
      expect(inbox?.groups.flatMap(({ rows }) => rows.map(({ id }) => id))).toEqual(["open"]);
      expect(inbox?.groups[0].suggestion).toBeNull();
    });

    it("keeps it under Possible Duplicates alone", async () => {
      session.client = fakeClient([
        storedRow("bill", "2026-10-05", { ...decided, possible_duplicate: true }),
      ]);

      const inbox = await loadReviewInbox("2026-11", "us-and-germany");

      expect(inbox).toMatchObject({ left: 0, groups: [], noMerchant: [], transfers: [], empty: null });
      expect(inbox?.duplicates.map(({ id, typeLabel }) => [id, typeLabel])).toEqual([["bill", "Split"]]);
    });
  });

  it("reads each account's format, so rows on two accounts can match", async () => {
    session.client = fakeClient([
      storedRow("out", "2026-10-05", { amount_minor: -50000, base_amount_minor: -50000 }),
      storedRow("in", "2026-10-06", {
        account_id: "acct-2",
        amount_minor: 50000,
        base_amount_minor: 50000,
      }),
    ]);

    const inbox = await loadReviewInbox("2026-11", "us-and-germany");

    expect(inbox?.transfers.map(({ key }) => key)).toEqual(["in,out"]);
  });

  describe("with a row on a German account", () => {
    const rows = () => [
      storedRow("us-row", "2026-10-05"),
      storedRow("de-row", "2026-10-06", {
        account_id: "acct-de",
        amount_minor: -2500,
        currency: "EUR",
        description: "SYNTHETIC MARKT",
        base_amount_minor: -2700,
      }),
    ];

    it("lists it with US and Germany", async () => {
      session.client = fakeClient(rows());

      const inbox = await loadReviewInbox("2026-11", "us-and-germany");

      expect(inbox?.left).toBe(2);
    });

    it("leaves it out with US Only, so nothing counts or sorts it", async () => {
      session.client = fakeClient(rows());

      const inbox = await loadReviewInbox("2026-11", "us-only");

      expect(inbox?.left).toBe(1);
      expect(inbox?.groups.flatMap((group) => group.rows.map(({ id }) => id))).toEqual([
        "us-row",
      ]);
    });
  });

  it("lists waiting reimbursements of any month, on the shown accounts only", async () => {
    const waiting = { type: "reimbursement", amount_minor: 4500, base_amount_minor: 4500 };
    session.client = fakeClient([
      storedRow("us-friend", "2025-03-02", waiting),
      storedRow("de-friend", "2026-10-06", { ...waiting, account_id: "acct-de", currency: "EUR" }),
    ]);
    const ids = async (countries: "us-only" | "us-and-germany") =>
      (await loadReviewInbox("2026-11", countries))?.waiting.rows.map(({ id }) => id);

    expect(await ids("us-and-germany")).toEqual(["de-friend", "us-friend"]);
    expect(await ids("us-only")).toEqual(["us-friend"]);
  });

  it("stops on a failed settings read, so it's reported", async () => {
    session.client = fakeClient([storedRow("row-1", "2026-10-05")]);
    const failure = new DatabaseError("read-settings");

    await expect(loadReviewInbox("2026-11", Promise.reject(failure))).rejects.toBe(failure);
  });

  it.each([
    ["accounts", "read-accounts"],
    ["categories", "read-categories"],
    ["open rows", "read-review-rows"],
    ["confirmed rows", "read-confirmed-rows"],
    ["reimbursements", "read-reimbursements"],
    ["links", "read-reimbursement-links"],
    // Asked only when nothing is open and nothing is confirmed.
    ["any row", "read-any-row"],
  ])("gives null and reports once, by name, when reading %s fails", async (read, code) => {
    takeReports();
    session.client = fakeClient([], read);

    expect(await loadReviewInbox("2026-11", "us-and-germany")).toBeNull();
    const { routes, reported } = takeReports();
    expect(routes).toEqual(["/review"]);
    expectReports(reported, [code]);
  });

  it("gives null when a read fails, so the inbox never claims to be done", async () => {
    session.client = fakeClient([storedRow("row-1", "2026-10-05")], true);

    expect(await loadReviewInbox("2026-11", "us-and-germany")).toBeNull();
  });
});
