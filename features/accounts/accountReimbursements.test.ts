import { describe, expect, it, vi } from "vitest";
import {
  linkedTables,
  storedLink,
  storedRow,
  type StoredRow,
} from "@/features/budget/__fixtures__/linkedTables";
import { recordingClient } from "@/lib/__fixtures__/recordingClient";
import { loadAccountScreen } from "./loadAccountScreen";
import type { PeriodChoice } from "./period";

/** What money paid back does to an Account page's figures. */

const session = vi.hoisted(() => ({ client: null as unknown }));

vi.mock("@/features/auth/requireSession", () => ({
  serverClient: async () => session.client,
}));

const AUTUMN: PeriodChoice = { kind: "range", from: "2026-09", to: "2026-10" };

const spending = (id: string, postedOn: string, minor: number, category: string) =>
  storedRow(id, { postedOn, minor, type: "spending", category });

const dinner = spending("dinner", "2026-10-28", -20000, "dining");
const food = spending("food", "2026-10-02", -5000, "groceries");
const earlier = spending("earlier", "2026-09-03", -3000, "dining");
const gift = storedRow("gift", { postedOn: "2026-10-09", minor: -700, type: "personal" });
/** Posted after the period, on another account, so the page never reads its row. */
const friend = storedRow("friend", {
  postedOn: "2026-11-03",
  minor: 20000,
  type: "reimbursement",
  account: "acct-savings",
});
const ROWS = [dinner, food, earlier, gift, friend];

async function load(
  rows: readonly StoredRow[],
  links: ReturnType<typeof storedLink>[],
  { account = "acct-checking", period = AUTUMN }: { account?: string; period?: PeriodChoice } = {},
) {
  const recording = recordingClient(linkedTables(rows, links));
  session.client = recording.client;
  const screen = await loadAccountScreen(account, period, "2026-11-15", "us-and-germany");
  if (screen?.status !== "ready") throw new Error("Expected a ready screen.");

  const figures = {
    categories: screen.categories.map(({ name, amount, dropped }) => [name, amount, dropped]),
    total: screen.total.amount,
    personal: screen.personal,
    trend: screen.trend?.layout.columns.map(({ readouts }) => readouts[0].value),
    merchants: screen.merchants.lines.map(({ name, total, visits }) => [name, total, visits]),
  };
  return { recording, figures };
}

describe("a payment paid back in part", () => {
  it("counts less in its slice, the trend and Top Merchants", async () => {
    const { figures } = await load(ROWS, [storedLink(friend, dinner, 12000)]);

    expect(figures).toEqual({
      // 20000 less 12000, and September's 3000.
      categories: [
        ["Dining", "$110.00", false],
        ["Groceries", "$50.00", false],
      ],
      total: "$160.00",
      personal: "$7.00",
      trend: ["$30.00", "$130.00"],
      merchants: [
        ["SAMPLE DINNER", "$80.00", "1"],
        ["SAMPLE FOOD", "$50.00", "1"],
        ["SAMPLE EARLIER", "$30.00", "1"],
      ],
    });
  });

  it("counts the same in All Months, which reads every row", async () => {
    const { figures } = await load(ROWS, [storedLink(friend, dinner, 12000)], {
      period: { kind: "all" },
    });

    expect(figures.total).toBe("$160.00");
  });
});

describe("a payment paid back in full", () => {
  const links = [storedLink(friend, dinner, 20000)];

  it("isn't listed as a merchant, and its visit still counts beside another", async () => {
    const again = { ...earlier, description: dinner.description };

    expect((await load(ROWS, links)).figures.merchants.map(([name]) => name)).toEqual([
      "SAMPLE FOOD",
      "SAMPLE EARLIER",
    ]);
    expect((await load([dinner, again, friend], links)).figures.merchants).toEqual([
      ["SAMPLE DINNER", "$30.00", "2"],
    ]);
  });

  it("leaves its category listed muted when nothing else is in it", async () => {
    expect((await load([dinner, food, friend], links)).figures.categories).toEqual([
      ["Groceries", "$50.00", false],
      ["Dining", "$0.00", true],
    ]);
  });
});

it("counts a euro payment less in euros when dollars came back", async () => {
  const hotel = storedRow("hotel", {
    postedOn: "2026-10-10",
    minor: -20000,
    type: "spending",
    category: "travel",
    account: "acct-giro",
    rate: "1.08",
  });

  const { figures } = await load([hotel, friend], [storedLink(friend, hotel, 10000, 9259)], {
    account: "acct-giro",
  });

  expect(figures.total).toBe("€107.41");
});

it("reads the links once, in the same round trip as the rows", async () => {
  const { recording } = await load(ROWS, [storedLink(friend, dinner, 12000)]);

  const reads = recording.requests.filter(({ table }) => table === "reimbursement_links");
  expect(reads.map(({ wave, rows }) => [wave, rows])).toEqual([[1, 1]]);
  expect(recording.serialRoundTrips()).toBe(1);
});
