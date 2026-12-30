import { describe, expect, it, vi } from "vitest";
import { splitRow, storedLink, storedRow } from "@/features/budget/__fixtures__/linkedTables";
import { expectReports } from "@/features/monitoring/__fixtures__/expectReports";
import { fakeReporter, ignoreReports } from "@/features/monitoring/__fixtures__/fakeReporter";
import type { Countries } from "@/features/settings/countries";
import { recordingClient, type RecordingOptions } from "@/lib/__fixtures__/recordingClient";
import { FLIGHTS, inTrip, MARKET, PORTUGAL, splitInTrips, tripTables } from "./__fixtures__/tripTables";
import { ROW_LIMIT } from "./bulkTrip";
import { loadRowsForTrip } from "./loadBulkTrip";

vi.mock("@/features/auth/requireSession", () => ({ serverClient: vi.fn() }));
vi.mock("@/features/monitoring/report", () => import("@/features/monitoring/__fixtures__/reportsByRoute"));

const id = (last: number) => `11111111-2222-4333-8444-0000000001${last}`;
const postedOn = "2026-10-04";

const FLIGHT = inTrip(
  storedRow(id(10), { postedOn, minor: -60000, type: "spending", category: "travel", account: "acct-card" }),
  PORTUGAL,
  FLIGHTS,
);
/** $200.00, with $100.00 back from a friend. */
const DINNER = inTrip(
  storedRow(id(11), { postedOn, minor: -20000, type: "spending", category: "dining", account: "acct-card" }),
  null,
);
const FRIEND = inTrip(
  storedRow(id(12), { postedOn, minor: 10000, type: "reimbursement", account: "acct-savings" }),
  null,
);
/** €40.00, which was $44.00 when it was imported. */
const TRAIN = inTrip(
  storedRow(id(13), { postedOn, minor: -4000, type: "spending", category: "travel", account: "acct-giro", rate: "1.10" }),
  MARKET,
);
const SNACK = inTrip(storedRow(id(14), { postedOn, minor: -500, type: "personal" }), null);
const IN_REVIEW = inTrip(storedRow(id(15), { postedOn, minor: -700, type: "spending" }), null);
const HIDDEN = inTrip(
  storedRow(id(16), { postedOn, minor: -900, type: "spending", category: "dining", hidden: true }),
  null,
);
const SPLIT = splitInTrips(
  splitRow(id(17), { postedOn, minor: -3000 }, [
    ["Picnic", -2000, "groceries"],
    ["Lantern", -1000, "shopping"],
  ]),
  [
    [PORTUGAL, null],
    [null, null],
  ],
);
const ROWS = [FLIGHT, DINNER, FRIEND, TRAIN, SNACK, IN_REVIEW, HIDDEN, SPLIT];

function connect(recording?: RecordingOptions) {
  const tables = {
    ...tripTables({ rows: ROWS }),
    reimbursement_links: [storedLink(FRIEND, DINNER, 10000)],
  };
  return recordingClient(tables, recording);
}

async function readFor(rows: readonly { id: string }[], countries: Countries = "us-and-germany") {
  const ids = rows.map((row) => row.id);
  const result = await loadRowsForTrip(connect().client, ids, countries, ignoreReports);
  if (!result.ok) throw new Error(result.message);
  return result.read;
}

describe("what the dialog counts", () => {
  it("is what a trip would: less what was paid back, with German rows in their stored dollars", async () => {
    // 600.00 and 44.00, and 200.00 less the 100.00 that came back.
    expect((await readFor([FLIGHT, DINNER, TRAIN])).counted).toEqual({ minor: 74400, rows: 3 });
  });

  it("leaves out rows that aren't Spending, need review or are hidden, which can still be added", async () => {
    const { rows, counted } = await readFor([FLIGHT, FRIEND, SNACK, IN_REVIEW, HIDDEN]);

    expect(counted).toEqual({ minor: 60000, rows: 1 });
    expect(rows).toHaveLength(5);
  });
});

describe("what the dialog opens with", () => {
  it("is every trip by name, and the trip each row is in now", async () => {
    const { choices, rows } = await readFor([FLIGHT, DINNER, TRAIN]);

    expect(choices.map(({ name, categories }) => [name, categories.length])).toEqual([
      ["Lake Weekend", 0],
      ["Portugal Trip", 3],
      ["Winter Market", 0],
    ]);
    expect(rows).toEqual([
      { id: FLIGHT.id, trip: { tripId: PORTUGAL, tripCategoryId: FLIGHTS } },
      { id: DINNER.id, trip: null },
      { id: TRAIN.id, trip: { tripId: MARKET, tripCategoryId: null } },
    ]);
  });

  it("has no row that was split since", async () => {
    expect(await readFor([FLIGHT, SPLIT])).toMatchObject({
      rows: [{ id: FLIGHT.id }],
      counted: { minor: 60000, rows: 1 },
    });
  });

  it("has no row on an account that US Only hides", async () => {
    expect(await readFor([FLIGHT, TRAIN], "us-only")).toMatchObject({
      rows: [{ id: FLIGHT.id }],
      counted: { minor: 60000, rows: 1 },
    });
  });
});

describe("the read", () => {
  it("takes one round trip, asks for the rows by ID alone, and holds none of their text", async () => {
    const recording = connect();
    // More than one request's worth, and those go at once too.
    const others = Array.from(
      { length: 150 },
      (_, index) => `22222222-2222-4333-8444-${String(index).padStart(12, "0")}`,
    );

    await loadRowsForTrip(recording.client, [FLIGHT.id, ...others], "us-only", ignoreReports);

    expect(recording.serialRoundTrips()).toBe(1);
    const asked = recording.requests.filter(({ table }) => table === "transactions");
    expect(asked).toHaveLength(2);
    for (const { filters, columns } of asked) {
      expect(filters).toEqual([expect.stringMatching(/^id=in\.\([0-9a-f,-]+\)$/)]);
      expect(columns).not.toMatch(/description|purpose|bank_/);
    }
  });

  it.each<[string, string[]]>([
    ["none", []],
    ["something that isn't one", ["SAMPLE"]],
    ["too many", Array.from({ length: ROW_LIMIT + 1 }, () => FLIGHT.id)],
    ["no list", "SAMPLE" as unknown as string[]],
  ])("isn't made for row IDs that are %s", async (_name, ids) => {
    const recording = connect();

    expect(await loadRowsForTrip(recording.client, ids, "us-only", ignoreReports)).toMatchObject({ ok: false });
    expect(recording.requests).toEqual([]);
  });

  it.each([
    ["transactions", "read-rows-by-id"],
    ["trips", "read-trips"],
    ["trip_categories", "read-trip-categories"],
    ["reimbursement_links", "read-reimbursement-links"],
    ["accounts", "read-accounts"],
    ["categories", "read-categories"],
  ])("says so in words when %s can't be read, and is reported by name", async (failingTable, code) => {
    const { report, reported } = fakeReporter();

    expect(
      await loadRowsForTrip(connect({ failingTable }).client, [FLIGHT.id], "us-only", report),
    ).toEqual({ ok: false, message: "The trips can't be loaded. Close this, then try again." });
    expectReports(reported, [code]);
  });
});
