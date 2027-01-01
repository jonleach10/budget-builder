import { describe, expect, it, vi } from "vitest";
import type { Countries } from "@/features/settings/countries";
import { recordingClient } from "@/lib/__fixtures__/recordingClient";
import { linkedTables, storedEntry, storedRow, type StoredRow } from "./__fixtures__/linkedTables";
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

type Entries = readonly ReturnType<typeof storedEntry>[];

function readFrom(rows: readonly StoredRow[], entries: Entries = []) {
  const recording = recordingClient(linkedTables(rows, [], entries));
  session.client = recording.client;
  return recording;
}

async function tile(
  month: string,
  rows: readonly StoredRow[] = ROWS,
  view: BudgetView = "us",
  countries: Countries = "us-and-germany",
  entries: Entries = [],
) {
  readFrom(rows, entries);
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

describe("a German balance from an entry", () => {
  const germanRow = (id: string, postedOn: string, minor: number, extra: Partial<StoredRow> = {}) => ({
    ...storedRow(id, { postedOn, minor, type: "transfer", account: "acct-de-empty", rate: "1.08" }),
    ...extra,
  });
  const german = [
    germanRow("early", "2026-09-10", 1000),
    // Money that moved, whatever the owner made of the row.
    germanRow("hidden", "2026-10-20", -20000, { hidden: true }),
    germanRow("november", "2026-11-04", 5000),
  ];
  const entry = storedEntry("acct-de-empty", "2026-10-31", 965000);

  it("follows the month, forward from the entry and back through later rows", async () => {
    const rows = [...ROWS, ...german];

    expect(await tile(NOVEMBER, rows, "germany", "us-and-germany", [entry])).toEqual(
      held("€9,700.00", "Nov 4"),
    );
    expect(await tile(OCTOBER, rows, "germany", "us-and-germany", [entry])).toEqual(
      held("€9,650.00", "Oct 31"),
    );
    // The hidden row's €200.00 was still there at the end of September.
    expect(await tile("2026-09", rows, "germany", "us-and-germany", [entry])).toEqual(
      held("€9,850.00", "Sep 10"),
    );
  });

  it("adds to the US one in Combined, at the saved rate", async () => {
    // €9,700.00 at 1.08 is $10,476.00.
    expect(await tile(NOVEMBER, [...ROWS, ...german], "combined", "us-and-germany", [entry])).toEqual(
      expect.objectContaining({
        value: "$15,829.12",
        hint: "US as of Nov 3, Germany as of Nov 4",
      }),
    );
  });

  it("is never sent to the browser with US Only", async () => {
    readFrom([...ROWS, ...german], [entry]);
    const { screens } = await loadOverviewViews(NOVEMBER, NOVEMBER, "us-only");

    expect(Object.keys(screens)).toEqual(["us"]);
    expect(JSON.stringify(screens)).not.toMatch(/German|Commerzbank|EUR|€|acct-|9,700|15,829/);
  });
});

describe("the savings balance's reads", () => {
  const savingsReads = (recording: ReturnType<typeof readFrom>) =>
    recording.requests.filter(
      ({ table, columns }) => table === "savings_balances" || columns.includes("balance_minor"),
    );

  it.each([
    ["the current month", NOVEMBER],
    ["a month outside the trend", "2024-02"],
  ])("are the rows and the entries, in the same round trip as the rest, for %s", async (_name, month) => {
    const recording = readFrom(ROWS, [storedEntry("acct-savings", "2026-10-31", 1)]);

    await loadOverviewViews(month, NOVEMBER, "us-and-germany");

    // Hidden rows aren't left out, and no bank text is asked for or named.
    expect(savingsReads(recording).map(({ table, columns, filters, wave, counted }) => ({
      table, columns, filters, wave, counted,
    }))).toEqual([
      {
        table: "transactions",
        columns:
          "id, account_id, posted_on, amount_minor, base_amount_minor, balance_minor, " +
          "account:accounts!transactions_user_id_account_id_fkey!inner(id)",
        filters: ["account.is_savings=eq.true"],
        wave: 1,
        counted: true,
      },
      {
        table: "savings_balances",
        columns: "id, account_id, balance_on, amount_minor",
        filters: [],
        wave: 1,
        counted: true,
      },
    ]);
    expect(recording.serialRoundTrips()).toBe(1);
  });

  it("read only the savings accounts' rows, later months' too", async () => {
    const recording = readFrom(ROWS);

    await loadOverviewViews(OCTOBER, NOVEMBER);

    expect(savingsReads(recording).map(({ rows }) => rows)).toEqual([october.length + 1, 0]);
  });

  it.each([
    ["the current month", NOVEMBER, [["2025-11-01", "2026-11-30"]]],
    ["a month in the trend", OCTOBER, [["2025-10-01", "2026-11-30"]]],
    // Its own year, and the trend's beside it, so neither passes a page.
    ["a month before the trend", "2024-02", [["2023-02-01", "2024-02-29"], ["2025-11-01", "2026-11-30"]]],
  ])("read the saved rates from a year before to the current month's end, for %s", async (_name, month, spans) => {
    const recording = readFrom(ROWS);

    await loadOverviewViews(month, NOVEMBER);

    const rates = recording.requests.filter(({ table }) => table === "fx_rates");
    expect(rates.map(({ filters }) => filters.slice(2))).toEqual(
      spans.map(([from, to]) => [`rate_date=gte.${from}`, `rate_date=lte.${to}`]),
    );
    expect(rates.every(({ wave }) => wave === 1)).toBe(true);
  });
});
