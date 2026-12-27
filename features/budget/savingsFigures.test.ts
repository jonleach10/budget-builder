import { describe, expect, it, vi } from "vitest";
import type { Countries } from "@/features/settings/countries";
import { recordingClient } from "@/lib/__fixtures__/recordingClient";
import { linkedTables, storedRow, type StoredRow } from "./__fixtures__/linkedTables";
import { loadOverviewViews } from "./loadScreens";
import type { BudgetView } from "./screenParams";

/** The savings balance on Overview, from the stored rows, and what its read asks for. */

const session = vi.hoisted(() => ({ client: null as unknown }));

vi.mock("@/features/auth/requireSession", () => ({
  serverClient: async () => session.client,
}));

const [OCTOBER, NOVEMBER] = ["2026-10", "2026-11"];

/** A row on Savings that left this balance. */
function savingsRow(
  id: string,
  postedOn: string,
  minor: number,
  balance: number | null,
  extra: Partial<StoredRow> = {},
): StoredRow {
  return {
    ...storedRow(id, { postedOn, minor, type: "transfer", account: "acct-savings" }),
    balance_minor: balance,
    ...extra,
  };
}

const october = [
  savingsRow("deposit", "2026-10-05", 25000, 525000),
  savingsRow("interest", "2026-10-31", 312, 525312),
];
const november = savingsRow("more", "2026-11-03", 10000, 535312);
/** Money in a checking account, whose rows carry a balance too. */
const checking: StoredRow = {
  ...storedRow("coffee", { postedOn: "2026-11-04", minor: -500, type: "spending", category: "dining" }),
  balance_minor: 99500,
};
const ROWS = [...october, november, checking];

function readFrom(rows: readonly StoredRow[]) {
  const recording = recordingClient(linkedTables(rows, []));
  session.client = recording.client;
  return recording;
}

async function tile(
  month: string,
  rows: readonly StoredRow[] = ROWS,
  view: BudgetView = "us",
  countries: Countries = "us-and-germany",
) {
  readFrom(rows);
  const screen = (await loadOverviewViews(month, NOVEMBER, countries)).screens[view];
  if (screen?.status !== "ready") throw new Error("Expected a ready screen.");
  return screen.savings;
}

const held = (value: string, date: string) =>
  expect.objectContaining({ value, hint: `As of ${date}` });

describe("the savings balance on Overview", () => {
  it("is the savings account's, at the end of the month shown", async () => {
    expect(await tile(NOVEMBER)).toEqual(held("$5,353.12", "Nov 3"));
    expect(await tile(OCTOBER)).toEqual(held("$5,253.12", "Oct 31"));
  });

  it("is the month's end's for a month before the 12 the trend covers", async () => {
    const old = savingsRow("old", "2024-02-29", 1000, 90000);

    expect(await tile("2024-03", [old, ...ROWS])).toEqual(held("$900.00", "Feb 29, 2024"));
  });

  it("says Combined's leaves Germany out, and that Germany has none", async () => {
    expect((await tile(OCTOBER, ROWS, "combined")).hint).toBe(
      "US only, as of Oct 31. Germany has no balance yet.",
    );
    expect((await tile(OCTOBER, ROWS, "germany")).hasBalance).toBe(false);
  });

  it("counts a hidden row, a split one and one that needs review, as the bank does", async () => {
    const day = [
      savingsRow("a", "2026-11-10", 1000, 536312, { hidden: true }),
      savingsRow("b", "2026-11-10", 2000, 538312, { type: null }),
      savingsRow("c", "2026-11-10", -500, 537812, {
        type: "split",
        parts: [
          { id: "c1", position: 0, amount_minor: -300, type: "personal", category_id: null },
          { id: "c2", position: 1, amount_minor: -200, type: "personal", category_id: null },
        ],
      }),
    ];

    expect(await tile(NOVEMBER, [...ROWS, ...day])).toEqual(held("$5,378.12", "Nov 10"));
  });

  it("isn't sure of a day whose last row has no balance from the bank", async () => {
    const pending = savingsRow("pending", "2026-11-03", -2000, null);

    expect(await tile(NOVEMBER, [...ROWS, pending])).toEqual(held("$5,253.12", "Oct 31"));
  });

  it("sends the browser nothing of a German account with US Only", async () => {
    for (const rows of [ROWS, [checking]]) {
      readFrom(rows);
      const { screens } = await loadOverviewViews(NOVEMBER, NOVEMBER, "us-only");
      expect(Object.keys(screens)).toEqual(["us"]);
      expect(JSON.stringify(screens)).not.toMatch(/German|Commerzbank|EUR|€|acct-/);
    }
  });
});

describe("the savings balance's read", () => {
  it.each([
    ["the current month", NOVEMBER, "2026-11-30"],
    ["a month outside the trend", "2024-02", "2024-02-29"],
  ])("is one request, in the same round trip as the rest, for %s", async (_name, month, end) => {
    const recording = readFrom(ROWS);

    await loadOverviewViews(month, NOVEMBER, "us-and-germany");

    const reads = recording.requests.filter(({ columns }) => columns.includes("balance_minor"));
    expect(reads.map(({ table, wave, counted }) => [table, wave, counted])).toEqual([
      ["transactions", 1, true],
    ]);
    // Hidden rows aren't left out, and no bank text is asked for or named.
    expect(reads[0].filters).toEqual([
      "account.is_savings=eq.true",
      "account.format=eq.chase-bank",
      `posted_on=lte.${end}`,
    ]);
    expect(reads[0].columns).toBe(
      "id, account_id, posted_on, amount_minor, balance_minor, " +
        "account:accounts!transactions_user_id_account_id_fkey!inner(id)",
    );
    expect(recording.serialRoundTrips()).toBe(1);
  });

  it("reads only the savings account's rows, up to the month's end", async () => {
    const recording = readFrom(ROWS);

    await loadOverviewViews(OCTOBER, NOVEMBER);

    const reads = recording.requests.filter(({ columns }) => columns.includes("balance_minor"));
    expect(reads.map(({ rows }) => rows)).toEqual([october.length]);
  });
});
