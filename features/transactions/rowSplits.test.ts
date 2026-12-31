import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  linkedTables,
  splitRow,
  storedRow,
  type StoredRow,
} from "@/features/budget/__fixtures__/linkedTables";
import { expectReports } from "@/features/monitoring/__fixtures__/expectReports";
import { takeReports } from "@/features/monitoring/__fixtures__/reportsByRoute";
import type { Countries } from "@/features/settings/countries";
import { recordingClient } from "@/lib/__fixtures__/recordingClient";
import {
  NO_FILTERS,
  transactionsView,
  type TransactionFilters,
} from "./filterTransactions";
import { loadTransactionsScreen } from "./loadTransactions";

/** A split row on Transactions, from the stored rows and their parts. */

const session = vi.hoisted(() => ({ client: null as unknown }));

vi.mock("@/features/auth/requireSession", () => ({
  serverClient: async () => session.client,
}));
vi.mock("@/features/monitoring/report", () => import("@/features/monitoring/__fixtures__/reportsByRoute"));

const OCTOBER = "2026-10";

const bill = splitRow("bill", { postedOn: "2026-10-16", minor: -3796 }, [
  ["Cloud Storage", -299, "housing"],
  ["Family Music", -1699, "entertainment"],
  ["Language Lessons", -1299, "health"],
  [null, -499, null],
]);
const coffee = storedRow("coffee", {
  postedOn: "2026-10-18",
  minor: -650,
  type: "spending",
  category: "dining",
});
const shop = splitRow(
  "shop",
  { postedOn: "2026-10-10", minor: -3000, account: "acct-giro", rate: "1.0837" },
  [
    ["Soap", -1000, "groceries"],
    ["Towels", -1000, "shopping"],
    ["Socks", -1000, "travel"],
  ],
);

async function load(rows: readonly StoredRow[], countries: Countries = "us-and-germany") {
  const recording = recordingClient(linkedTables(rows, []));
  session.client = recording.client;
  return { recording, screen: await loadTransactionsScreen(OCTOBER, countries) };
}

async function linesOf(rows: readonly StoredRow[]) {
  const { screen } = await load(rows);
  if (screen === null) throw new Error("Expected a screen.");
  return screen.lines;
}

beforeEach(() => {
  takeReports();
});

describe("a split row", () => {
  it("is one line with the bank's amount, and its parts in the owner's order", async () => {
    const [line, ...others] = await linesOf([bill]);

    expect(others).toEqual([]);
    expect(line).toMatchObject({
      title: "SAMPLE BILL",
      amount: "-$37.96",
      type: "split",
      typeLabel: "Split",
      category: null,
      needsReview: false,
    });
    expect(line.split).toEqual({
      parts: [
        { id: "bill-part-0", name: "Cloud Storage", type: "spending", categoryId: "cat-housing", detail: "Housing", minor: -299, amount: "-$2.99", original: null },
        { id: "bill-part-1", name: "Family Music", type: "spending", categoryId: "cat-entertainment", detail: "Entertainment", minor: -1699, amount: "-$16.99", original: null },
        { id: "bill-part-2", name: "Language Lessons", type: "spending", categoryId: "cat-health", detail: "Health", minor: -1299, amount: "-$12.99", original: null },
        { id: "bill-part-3", name: null, type: "personal", categoryId: null, detail: "Personal, not in the budget", minor: -499, amount: "-$4.99", original: null },
      ],
    });
  });

  it("shows a German one's parts in dollars that add up, with the euros under them", async () => {
    const [line] = await linesOf([shop]);

    expect([line.amount, line.original]).toEqual(["-$32.51", "-€30.00"]);
    expect(line.split?.parts.map(({ amount, original }) => [amount, original])).toEqual([
      ["-$10.84", "-€10.00"],
      ["-$10.83", "-€10.00"],
      ["-$10.84", "-€10.00"],
    ]);
  });

  it("goes with its parts under US Only, and nothing of it is sent to the browser", async () => {
    const { screen } = await load([shop, coffee], "us-only");

    expect(screen?.lines.map(({ id }) => id)).toEqual(["coffee"]);
    expect(JSON.stringify(screen)).not.toMatch(/SAMPLE SHOP|shop-part|soap|towels|socks/i);
  });

  it("brings its parts in the read of the rows, so it costs no request", async () => {
    const requests = async (rows: readonly StoredRow[]) => {
      const { recording } = await load(rows);
      expect(recording.serialRoundTrips()).toBe(1);
      return recording.requests.map(({ table, columns }) => [table, columns]);
    };

    const withSplit = await requests([bill, coffee]);
    expect(withSplit).toEqual(await requests([coffee]));
    expect(withSplit.map(([table]) => table)).not.toContain("transaction_parts");
    // The stand-in database gives back whole parts, whatever was asked for.
    expect(withSplit).toContainEqual([
      "transactions",
      expect.stringContaining(
        "parts:transaction_parts!parts_transaction_fkey(id, position, amount_minor, type, category_id, note)",
      ),
    ]);
  });

  describe("whose parts don't add up to it", () => {
    it("is still listed with what's stored, says so, and is reported once", async () => {
      const lines = await linesOf([
        { ...bill, parts: bill.parts.slice(1) },
        { ...shop, parts: shop.parts.slice(0, 2) },
        coffee,
      ]);

      expect(lines.map(({ id, amount }) => [id, amount])).toEqual([
        ["coffee", "-$6.50"],
        ["bill", "-$37.96"],
        ["shop", "-$32.51"],
      ]);
      expect(lines.map(({ split }) => split?.doesntAddUp)).toEqual([undefined, true, true]);
      expect(lines[1].split?.parts.map(({ name, amount }) => [name, amount])).toEqual([
        ["Cloud Storage", "-$2.99"],
        ["Family Music", "-$16.99"],
        ["Language Lessons", "-$12.99"],
      ]);
      // A part of a euro row has no share of the dollars, so it shows its euros.
      expect(lines[2].split?.parts.map(({ amount, original }) => [amount, original])).toEqual([
        ["-€10.00", null],
        ["-€10.00", null],
      ]);
      expectReports(takeReports().reported, ["bad-split"]);
    });

    it("is still listed when it has no parts at all", async () => {
      const [line] = await linesOf([{ ...bill, parts: [] }]);

      expect(line.split).toEqual({ doesntAddUp: true, parts: [] });
      expectReports(takeReports().reported, ["bad-split"]);
    });

    it("isn't said of one that's right, and nothing is reported", async () => {
      const [line] = await linesOf([bill]);

      expect(line.split).not.toHaveProperty("doesntAddUp");
      expectReports(takeReports().reported, []);
    });
  });
});

it("says nothing about parts on a row that isn't split", async () => {
  const [line] = await linesOf([coffee]);

  expect(line).not.toHaveProperty("split");
});

describe("finding a split row", () => {
  /** What shows for the filters, with the parts that were found. */
  async function found(changes: Partial<TransactionFilters>, rows = [bill, coffee]) {
    const { lines, subtitle } = transactionsView(
      await linesOf(rows),
      { ...NO_FILTERS, ...changes },
      OCTOBER,
    );
    return { subtitle, rows: lines.map(({ id, split }) => [id, split?.found]) };
  }

  it("counts bank rows, and finds no part while nothing looks for one", async () => {
    expect(await found({})).toEqual({
      subtitle: "2 rows in October 2026.",
      rows: [["coffee", undefined], ["bill", undefined]],
    });
  });

  it.each<[string, Partial<TransactionFilters>, unknown[]]>([
    ["by a category one part has", { type: "spending", categoryId: "cat-health" }, [["bill", ["bill-part-2"]]]],
    ["by a type some parts have", { type: "personal" }, [["bill", ["bill-part-3"]]]],
    [
      "beside a row that isn't split",
      { type: "spending" },
      [["coffee", undefined], ["bill", ["bill-part-0", "bill-part-1", "bill-part-2"]]],
    ],
    ["by a part's name, ignoring case", { search: "family MUSIC" }, [["bill", ["bill-part-1"]]]],
    ["by its own text, which looks for no part", { search: "sample bill" }, [["bill", undefined]]],
    ["by its own text and a category", { search: "sample bill", type: "spending", categoryId: "cat-housing" }, [["bill", ["bill-part-0"]]]],
    ["not when no part has the category", { type: "spending", categoryId: "cat-gas" }, []],
    ["not when no part has the type", { type: "income" }, []],
    ["not when one part has the name and another the type", { search: "family music", type: "personal" }, []],
    ["not as a row that needs review", { needsReview: true }, []],
  ])("works %s", async (_name, changes, rows) => {
    expect((await found(changes)).rows).toEqual(rows);
  });

  it("leaves a hidden one out unless Show Hidden is on, whatever its parts are", async () => {
    const hidden = [{ ...bill, hidden: true }];

    expect((await found({ type: "personal" }, hidden)).rows).toEqual([]);
    expect((await found({ type: "personal", showHidden: true }, hidden)).rows).toEqual([
      ["bill", ["bill-part-3"]],
    ]);
  });
});
