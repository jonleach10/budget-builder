import { describe, expect, it, vi } from "vitest";
import type { Countries } from "@/features/settings/countries";
import { recordingClient } from "@/lib/__fixtures__/recordingClient";
import {
  linkedTables,
  splitRow,
  storedEntry,
  storedLink,
  storedRow,
  type StoredRow,
} from "./__fixtures__/linkedTables";
import { loadOverviewViews } from "./loadScreens";
import { lastMonths } from "./months";
import type { BudgetView } from "./screenParams";

/**
 * Money Saved and the savings chart from the stored rows, so that no money is
 * counted twice, however its rows are typed, paired, hidden, split or paid back.
 */

const session = vi.hoisted(() => ({ client: null as unknown }));

vi.mock("@/features/auth/requireSession", () => ({
  serverClient: async () => session.client,
}));

const [OCTOBER, NOVEMBER] = ["2026-10", "2026-11"];
const OCTOBER_COLUMN = 10;

const onSavings = { account: "acct-savings", postedOn: "2026-10-05" } as const;
const onChecking = { account: "acct-checking", postedOn: "2026-10-05" } as const;

/** 250.00 from checking to savings, paired, as import stores one with a transfer number. */
const move = [
  storedRow("move-out", { ...onChecking, minor: -25000, type: "transfer" }),
  storedRow("move-in", { ...onSavings, minor: 25000, type: "transfer" }),
].map((row) => ({ ...row, transfer_pair_id: "pair-1" }));

const brokerage = storedRow("brokerage", { ...onChecking, minor: -100000, type: "saved" });

type Options = {
  view?: BudgetView;
  countries?: Countries;
  links?: ReturnType<typeof storedLink>[];
  entries?: ReturnType<typeof storedEntry>[];
};

async function overview(
  month: string,
  rows: readonly StoredRow[],
  { view = "us", countries = "us-and-germany", links = [], entries = [] }: Options = {},
) {
  session.client = recordingClient(linkedTables(rows, links, entries)).client;
  const screen = (await loadOverviewViews(month, NOVEMBER, countries)).screens[view];
  if (screen?.status !== "ready") throw new Error("Expected a ready screen.");
  return screen;
}

const moneySaved = async (rows: readonly StoredRow[], options?: Options) =>
  (await overview(OCTOBER, rows, options)).moneySaved;

describe("Money Saved", () => {
  it("counts a move from checking to savings once, by its savings side", async () => {
    expect(await moneySaved(move)).toBe("$250.00");
  });

  it("says how far the savings account's rows go, until one is from the month's last day or later", async () => {
    const interest = storedRow("interest", { ...onSavings, postedOn: "2026-10-31", minor: 312, type: "income" });

    // The figure is the same either way.
    expect(await overview(OCTOBER, [...move, brokerage])).toMatchObject({
      moneySaved: "$1,250.00",
      moneySavedNote: "Sandbox Savings has no rows after Oct 5.",
    });
    expect(await overview(OCTOBER, [...move, brokerage, interest])).toMatchObject({
      moneySaved: "$1,253.12",
      moneySavedNote: null,
    });
  });

  it("counts the savings side in the month the bank booked it there", async () => {
    const late = move.map((row) =>
      row.id === "move-in" ? { ...row, posted_on: "2026-11-01" } : row,
    );

    expect((await overview(OCTOBER, late)).moneySaved).toBe("$0.00");
    expect((await overview(NOVEMBER, late)).moneySaved).toBe("$250.00");
  });

  it("adds what went to brokerage to what went to savings", async () => {
    expect(await moneySaved([...move, brokerage])).toBe("$1,250.00");
  });

  it("counts nothing new when money goes from savings to brokerage", async () => {
    const onward = storedRow("onward", { ...onSavings, minor: -25000, type: "saved" });

    // It left savings and it reached brokerage.
    expect(await moneySaved([onward])).toBe("$0.00");
    expect(await moneySaved([...move, onward])).toBe("$250.00");
  });

  it("counts a move once when both its sides are typed Saved", async () => {
    const typed = move.map((row) => ({ ...row, type: "saved", transfer_pair_id: null }));

    expect(await moneySaved(typed)).toBe("$250.00");
  });

  // Known limits, which the owner is told of: nothing stored links a move's two
  // rows once one of them is typed Saved.
  it.each([
    ["twice when only its checking side is typed Saved", "move-out", "$500.00"],
    ["not at all when only its savings side is, like money back from brokerage", "move-in", "$0.00"],
  ])("counts a move %s", async (_how, savedId, total) => {
    const typed = move.map((row) => ({
      ...row,
      type: row.id === savedId ? "saved" : row.type,
      transfer_pair_id: null,
    }));

    expect(await moneySaved(typed)).toBe(total);
  });

  it("falls when money moves from savings back to checking", async () => {
    const back = [
      storedRow("back-out", { ...onSavings, minor: -40000, type: "transfer" }),
      storedRow("back-in", { ...onChecking, minor: 40000, type: "transfer" }),
    ];

    expect(await moneySaved(back)).toBe("-$400.00");
  });

  it.each([
    ["interest typed Income", { type: "income" }],
    ["a row that needs review", { type: null }],
    ["a hidden row, because the balance still moved", { type: "transfer", hidden: true }],
  ])("counts %s on a savings account", async (_which, how) => {
    const row = storedRow("row", { ...onSavings, minor: 312, ...how });

    expect(await moneySaved([row])).toBe("$3.12");
  });

  it("leaves out a hidden Saved row on another account, as every total does", async () => {
    expect(await moneySaved([{ ...brokerage, hidden: true }])).toBe("$0.00");
  });

  it("counts a split charge on a savings account once, not with its parts", async () => {
    const split = splitRow("split", { ...onSavings, minor: -5000 }, [
      ["Fee", -3000, "housing"],
      [null, -2000, null],
    ]);

    expect(await moneySaved([split])).toBe("-$50.00");
  });

  it("counts money paid back into savings as the bank booked it, and the payment not at all", async () => {
    const dinner = storedRow("dinner", {
      ...onChecking,
      minor: -20000,
      type: "spending",
      category: "dining",
    });
    const friend = storedRow("friend", { ...onSavings, minor: 10000, type: "reimbursement" });
    const links = [storedLink(friend, dinner, 10000)];

    const screen = await overview(OCTOBER, [dinner, friend], { links });

    expect(screen.moneySaved).toBe("$100.00");
    // It also came off the dinner, which is Spending and not saving.
    expect([screen.spent, screen.netSaved]).toEqual(["$100.00", "-$100.00"]);
  });

  describe("across countries", () => {
    const german = storedRow("german", {
      account: "acct-de-empty",
      postedOn: "2026-10-07",
      minor: 20000,
      type: "transfer",
      rate: "1.10",
    });
    const rows = [...move, brokerage, german];

    it("keeps each country's in its own view, and adds them at each row's saved rate", async () => {
      expect(await moneySaved(rows)).toBe("$1,250.00");
      expect(await moneySaved(rows, { view: "germany" })).toBe("€200.00");
      // €200.00 at the row's 1.10, and not October 1's 1.08.
      expect(await moneySaved(rows, { view: "combined" })).toBe("$1,470.00");
    });

    it("sends nothing of the German account with US Only, chart included", async () => {
      session.client = recordingClient(
        linkedTables(rows, [], [storedEntry("acct-de-empty", "2026-10-31", 965000)]),
      ).client;
      const { screens } = await loadOverviewViews(OCTOBER, NOVEMBER, "us-only");

      expect(Object.keys(screens)).toEqual(["us"]);
      expect(screens.us).toMatchObject({ savingsTrend: { note: expect.stringContaining("Savings") } });
      expect(JSON.stringify(screens)).not.toMatch(/German|Commerzbank|EUR|€|acct-|9,650/);
    });
  });
});

describe("the savings chart beside Money Saved", () => {
  const rows = [
    ...move,
    brokerage,
    storedRow("june", { account: "acct-savings", postedOn: "2026-06-12", minor: 7000, type: "income" }),
    storedRow("june-back", { account: "acct-checking", postedOn: "2026-06-20", minor: 3000, type: "saved" }),
    storedRow("hidden", { account: "acct-savings", postedOn: "2026-08-02", minor: -1500, type: "transfer", hidden: true }),
    storedRow("german", { account: "acct-de-empty", postedOn: "2026-09-09", minor: 5000, type: "transfer", rate: "1.08" }),
  ];
  /** "+$1,250.00" as minor units. */
  const minorOf = (text: string) => Number(text.replace(/[^\d-]/g, ""));

  // No row here has a balance from the bank, so the chart shows change, from the first row on.
  it.each([
    ["us", "June 1, 2026"],
    ["germany", "September 1, 2026"],
  ] as const)(
    "adds in each month what the tile says for it, in %s",
    async (view, start) => {
      const { savingsTrend } = await overview(NOVEMBER, rows, { view });
      const totals = savingsTrend!.layout.columns.map(({ readouts }) =>
        readouts.reduce((sum, { value }) => sum + minorOf(value), 0),
      );

      expect(savingsTrend!.note).toContain(`Savings shows the change since ${start}`);
      for (const [index, month] of lastMonths(NOVEMBER, 12).entries()) {
        const tile = (await overview(month, rows, { view })).moneySaved;
        expect(totals[index] - (totals[index - 1] ?? 0), month).toBe(minorOf(tile));
      }
    },
  );

  it("adds what the tile says in Combined too, where a rate is saved for the month", async () => {
    const { savingsTrend } = await overview(NOVEMBER, rows, { view: "combined" });
    const october = await overview(OCTOBER, rows, { view: "combined" });
    const [before, after] = [OCTOBER_COLUMN - 1, OCTOBER_COLUMN].map((column) =>
      savingsTrend!.layout.columns[column].readouts.reduce((sum, { value }) => sum + minorOf(value), 0),
    );

    expect(after - before).toBe(minorOf(october.moneySaved));
    expect(october.moneySaved).toBe("$1,250.00");
  });

  it("starts the running totals at the window, and shows both in the same months as the trend", async () => {
    const before = storedRow("before", { account: "acct-savings", postedOn: "2025-11-30", minor: 99900, type: "transfer" });
    const { savingsTrend } = await overview(NOVEMBER, [before, ...rows]);
    const { readouts, name } = savingsTrend!.layout.columns[OCTOBER_COLUMN];

    // 70.00 in June, less 15.00 in August, and 250.00 in October. 1,000.00 less June's 30.00.
    expect([name, ...readouts.map(({ label, value }) => `${label} ${value}`)]).toEqual([
      "October 2026",
      "Savings +$305.00",
      "Brokerage +$970.00",
    ]);
  });
});
