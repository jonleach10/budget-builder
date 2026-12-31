import { beforeEach, describe, expect, it, vi } from "vitest";
import { expectReports } from "@/features/monitoring/__fixtures__/expectReports";
import { takeReports } from "@/features/monitoring/__fixtures__/reportsByRoute";
import type { Countries } from "@/features/settings/countries";
import { recordingClient } from "@/lib/__fixtures__/recordingClient";
import {
  linkedTables,
  splitRow,
  storedRow,
  type StoredRow,
} from "./__fixtures__/linkedTables";
import { loadBudgetViews, loadOverviewViews } from "./loadScreens";
import type { BudgetView } from "./screenParams";

/** What a split charge does to Overview and Budget, from the stored rows and their parts. */

const session = vi.hoisted(() => ({ client: null as unknown }));

vi.mock("@/features/auth/requireSession", () => ({
  serverClient: async () => session.client,
}));
vi.mock("@/features/monitoring/report", () => import("@/features/monitoring/__fixtures__/reportsByRoute"));

const [OCTOBER, NOVEMBER] = ["2026-10", "2026-11"];

const bill = splitRow("bill", { postedOn: "2026-10-16", minor: -3796 }, [
  ["Cloud Storage", -299, "housing"],
  ["Family Music", -1699, "entertainment"],
  ["Language Lessons", -1299, "health"],
  ["Star Map", -499, null],
]);
const coffee = storedRow("coffee", {
  postedOn: "2026-10-18",
  minor: -650,
  type: "spending",
  category: "dining",
});
/** €30.00 saved as $32.51, which three parts of $10.84 would miss by a cent. */
const shop = splitRow(
  "shop",
  { postedOn: "2026-10-10", minor: -3000, account: "acct-giro", rate: "1.0837" },
  [
    ["Soap", -1000, "dining"],
    [null, -1000, "dining"],
    ["Socks", -1000, "travel"],
  ],
);

type Shown = { view?: BudgetView; countries?: Countries };

function readFrom(rows: readonly StoredRow[]) {
  const recording = recordingClient(linkedTables(rows, []));
  session.client = recording.client;
  return recording;
}

async function overview(
  rows: readonly StoredRow[],
  { view = "us", countries = "us-and-germany" }: Shown = {},
) {
  readFrom(rows);
  const screen = (await loadOverviewViews(OCTOBER, NOVEMBER, countries)).screens[view];
  if (screen?.status !== "ready") throw new Error("Expected a ready screen.");
  const { spent, netSaved, review, trend } = screen;
  return { spent, netSaved, review, trend: trend.columns[10].readouts[1].value };
}

/** October's categories with rows on Budget: what each spent, and the rows under it. */
async function budget(
  rows: readonly StoredRow[],
  { view = "us", countries = "us-and-germany" }: Shown = {},
) {
  readFrom(rows);
  const screen = (await loadBudgetViews(OCTOBER, countries)).screens[view];
  if (screen?.status !== "ready") throw new Error("Expected a ready screen.");
  return Object.fromEntries(
    screen.lines
      .filter(({ transactions }) => transactions.length > 0)
      .map(({ name, spent, transactions }) => [name, { spent, transactions }]),
  );
}

beforeEach(() => {
  takeReports();
});

describe("Overview with a split charge", () => {
  it("counts its Spending parts in the bank row's month, and leaves the Personal one out", async () => {
    expect(await overview([bill, coffee])).toEqual({
      // 37.96 less the 4.99 that's Personal, and 6.50.
      spent: "$39.47",
      netSaved: "-$39.47",
      review: "No rows need review.",
      trend: "$39.47",
    });
  });

  it("counts a split refund against its parts' categories", async () => {
    const refund = splitRow("refund", { postedOn: "2026-10-20", minor: 1998 }, [
      ["Cloud Storage", 299, "housing"],
      ["Family Music", 1699, "entertainment"],
    ]);

    expect((await overview([bill, refund])).spent).toBe("$12.99");
  });

  it("adds a German row's parts up to its saved dollars in Combined", async () => {
    expect((await overview([shop], { view: "germany" })).spent).toBe("€30.00");
    expect(await overview([shop], { view: "combined" })).toMatchObject({
      spent: "$32.51",
      trend: "$32.51",
    });
  });

  it("counts nothing of a hidden one", async () => {
    expect((await overview([{ ...bill, hidden: true }, coffee])).spent).toBe("$6.50");
  });
});

describe("Budget with a split charge", () => {
  it("lists each Spending part in its category, with the bank text under its name", async () => {
    const lines = await budget([bill, coffee]);

    expect(Object.keys(lines)).toEqual(["Dining", "Housing", "Entertainment", "Health"]);
    expect(lines.Entertainment).toEqual({
      spent: "$16.99",
      transactions: [
        {
          id: "bill-part-1",
          date: "Oct 16",
          title: "Family Music",
          bankText: "SAMPLE BILL",
          account: "Sandbox Checking",
          amount: "-$16.99",
          original: null,
          paidBack: null,
        },
      ],
    });
  });

  it("calls a part with no name what its row is called", async () => {
    const parts = [
      [null, -3000, "dining"],
      [null, -796, "travel"],
    ] as const;
    const unnamed = splitRow("bill", { postedOn: "2026-10-16", minor: -3796 }, parts);

    const titleOf = async (row: StoredRow) => {
      const [{ title, bankText }] = (await budget([row])).Dining.transactions;
      return [title, bankText];
    };
    expect(await titleOf(unnamed)).toEqual(["SAMPLE BILL", null]);
    expect(await titleOf({ ...unnamed, note: "October bill" })).toEqual([
      "October bill",
      "SAMPLE BILL",
    ]);
  });

  it("lists two parts in one category apart, with euros under the dollars that add up", async () => {
    const lines = await budget([shop], { view: "combined" });

    expect(lines.Dining.spent).toBe("$21.67");
    expect(
      lines.Dining.transactions.map(({ id, title, amount, original }) => [id, title, amount, original]),
    ).toEqual([
      ["shop-part-0", "Soap", "-$10.84", "-€10.00"],
      ["shop-part-1", "SAMPLE SHOP", "-$10.83", "-€10.00"],
    ]);
    expect(lines.Travel.spent).toBe("$10.84");
  });
});

describe("a split German charge with US Only", () => {
  it("counts nowhere, and nothing of it is sent to the browser", async () => {
    const usOnly = { countries: "us-only" } as const;

    expect((await overview([shop, coffee], usOnly)).spent).toBe("$6.50");
    readFrom([shop, coffee]);
    const screens = [
      await loadOverviewViews(OCTOBER, NOVEMBER, "us-only"),
      await loadBudgetViews(OCTOBER, "us-only"),
    ];
    expect(JSON.stringify(screens)).not.toMatch(/SAMPLE SHOP|shop-part|soap|socks/i);
  });
});

describe("the read of the parts", () => {
  const load = {
    Overview: () => loadOverviewViews(OCTOBER, NOVEMBER, "us-and-germany"),
    Budget: () => loadBudgetViews(OCTOBER, "us-and-germany"),
  };

  // The stand-in database gives back whole parts, whatever was asked for. Overview
  // shows no row's text, so it doesn't ask for a part's name.
  it.each([
    ["Overview", "id, position, amount_minor, type, category_id"],
    ["Budget", "id, position, amount_minor, type, category_id, note"],
  ] as const)(
    "comes with the rows on %s, so a split costs no request",
    async (screen, columnsOfParts) => {
      const requests = async (rows: readonly StoredRow[]) => {
        const recording = readFrom(rows);
        await load[screen]();
        expect(recording.serialRoundTrips()).toBe(1);
        return recording.requests.map(({ table, columns }) => [table, columns]);
      };

      const withSplit = await requests([bill, coffee]);
      expect(withSplit).toEqual(await requests([coffee]));
      expect(withSplit.map(([table]) => table)).not.toContain("transaction_parts");
      const reads = withSplit.filter(([, columns]) => columns.includes("parts:"));
      expect(reads.length).toBeGreaterThan(0);
      for (const [, columns] of reads) {
        expect(columns).toContain(
          `parts:transaction_parts!parts_transaction_fkey(${columnsOfParts})`,
        );
      }
    },
  );

  it("shows no figure when a split row's parts don't add up to it, and reports it", async () => {
    const short = { ...bill, parts: bill.parts.slice(1) };

    readFrom([short, coffee]);
    expect((await loadOverviewViews(OCTOBER, NOVEMBER, "us-only")).screens).toEqual({ us: null });
    expect((await loadBudgetViews(OCTOBER, "us-only")).screens).toEqual({ us: null });
    expectReports(takeReports().reported, ["bad-split", "bad-split"]);
  });
});
