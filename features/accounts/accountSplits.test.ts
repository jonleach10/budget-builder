import { describe, expect, it, vi } from "vitest";
import {
  linkedTables,
  splitRow,
  storedRow,
  type StoredRow,
} from "@/features/budget/__fixtures__/linkedTables";
import { recordingClient } from "@/lib/__fixtures__/recordingClient";
import { loadAccountScreen } from "./loadAccountScreen";
import type { PeriodChoice } from "./period";

/** What a split charge does to an Account page's figures. */

const session = vi.hoisted(() => ({ client: null as unknown }));

vi.mock("@/features/auth/requireSession", () => ({
  serverClient: async () => session.client,
}));

const AUTUMN: PeriodChoice = { kind: "range", from: "2026-09", to: "2026-10" };

const PARTS = [
  ["Cloud Storage", -299, "housing"],
  ["Family Music", -1699, "entertainment"],
  ["Language Lessons", -1299, "health"],
  ["Star Map", -499, null],
] as const;
const bill = splitRow("bill", { postedOn: "2026-10-16", minor: -3796 }, PARTS);
/** From the same shop, never split. */
const earlierBill = {
  ...storedRow("earlier", {
    postedOn: "2026-09-15",
    minor: -1000,
    type: "spending",
    category: "entertainment",
  }),
  description: bill.description,
};
const food = storedRow("food", {
  postedOn: "2026-10-02",
  minor: -5000,
  type: "spending",
  category: "groceries",
});
const gift = storedRow("gift", { postedOn: "2026-10-09", minor: -700, type: "personal" });

async function load(
  rows: readonly StoredRow[],
  { account = "acct-checking", period = AUTUMN }: { account?: string; period?: PeriodChoice } = {},
) {
  const recording = recordingClient(linkedTables(rows, []));
  session.client = recording.client;
  const screen = await loadAccountScreen(account, period, "2026-11-15", "us-and-germany");
  if (screen?.status !== "ready") throw new Error("Expected a ready screen.");

  const figures = {
    categories: screen.categories.map(({ name, amount }) => [name, amount]),
    total: screen.total.amount,
    personal: screen.personal,
    review: screen.review.text,
    trend: screen.trend?.layout.columns.map(({ readouts }) => readouts[0].value),
    merchants: screen.merchants.lines.map(({ name, total, visits }) => [name, total, visits]),
  };
  return { recording, figures };
}

describe("a split charge on the Account page", () => {
  it("counts its parts in the donut, the Personal total and the trend, and is one visit", async () => {
    const { figures } = await load([bill, earlierBill, food, gift]);

    expect(figures).toEqual({
      categories: [
        ["Groceries", "$50.00"],
        // September's 10.00 and a part of 16.99.
        ["Entertainment", "$26.99"],
        ["Health", "$12.99"],
        ["Housing", "$2.99"],
      ],
      total: "$92.97",
      // The gift, and the part that's Personal.
      personal: "$11.99",
      review: "No rows need review.",
      trend: ["$10.00", "$82.97"],
      merchants: [
        ["SAMPLE FOOD", "$50.00", "1"],
        // Three Spending parts and another bill, which are two bank rows.
        ["SAMPLE BILL", "$42.97", "2"],
      ],
    });
  });

  it("counts the same in All Months, which reads every row", async () => {
    const { figures } = await load([bill, earlierBill, food, gift], { period: { kind: "all" } });

    expect([figures.total, figures.personal]).toEqual(["$92.97", "$11.99"]);
  });

  it("isn't a visit when every part is Personal", async () => {
    const presents = splitRow("presents", { postedOn: "2026-10-16", minor: -3000 }, [
      ["Scarf", -2000, null],
      ["Hat", -1000, null],
    ]);

    const { figures } = await load([presents, food]);
    expect(figures.merchants).toEqual([["SAMPLE FOOD", "$50.00", "1"]]);
    expect(figures.personal).toBe("$30.00");
  });

  it("counts nothing of a hidden one", async () => {
    for (const period of [AUTUMN, { kind: "all" } as const]) {
      const { figures } = await load([{ ...bill, hidden: true }, food], { period });

      expect([figures.total, figures.personal]).toEqual(["$50.00", "$0.00"]);
    }
  });

  it("counts a German one in euros on its own account", async () => {
    const shop = splitRow(
      "shop",
      { postedOn: "2026-10-10", minor: -3000, account: "acct-giro", rate: "1.0837" },
      [
        ["Soap", -1000, "groceries"],
        ["Socks", -2000, "shopping"],
      ],
    );

    const { figures } = await load([shop], { account: "acct-giro" });
    expect(figures.categories).toEqual([
      ["Shopping", "€20.00"],
      ["Groceries", "€10.00"],
    ]);
    expect(figures.merchants).toEqual([["SAMPLE SHOP", "€30.00", "1"]]);
  });
});

it("reads the parts with the rows, so a split costs no request", async () => {
  const requests = async (rows: readonly StoredRow[]) => {
    const { recording } = await load(rows);
    expect(recording.serialRoundTrips()).toBe(1);
    return recording.requests.map(({ table, columns }) => [table, columns]);
  };

  const withSplit = await requests([bill, food]);
  expect(withSplit).toEqual(await requests([food]));
  expect(withSplit.map(([table]) => table)).not.toContain("transaction_parts");
  // The stand-in database gives back whole parts, whatever was asked for.
  expect(withSplit).toContainEqual([
    "transactions",
    expect.stringContaining(
      "parts:transaction_parts!parts_transaction_fkey(id, position, amount_minor, type, category_id, note)",
    ),
  ]);
});
