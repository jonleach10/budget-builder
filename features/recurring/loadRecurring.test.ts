import { beforeEach, describe, expect, it, vi } from "vitest";
import { addDays } from "@/features/fx/dates";
import { expectReports } from "@/features/monitoring/__fixtures__/expectReports";
import { takeReports } from "@/features/monitoring/__fixtures__/reportsByRoute";
import { recordingClient, type RecordingOptions } from "@/lib/__fixtures__/recordingClient";
import { charges, recurringTables, ROWS, STREAM, TODAY } from "./__fixtures__/recurringTables";
import { READ_DAYS, type RecurringRow } from "./detectRecurring";
import { loadRecurring } from "./loadRecurring";

const session = vi.hoisted(() => ({ client: null as unknown }));

vi.mock("@/features/auth/requireSession", () => ({
  serverClient: async () => session.client,
}));
vi.mock("@/features/monitoring/report", () => import("@/features/monitoring/__fixtures__/reportsByRoute"));

function connect(rows?: readonly RecurringRow[], options?: RecordingOptions) {
  const recording = recordingClient(recurringTables(rows), options);
  session.client = recording.client;
  return recording;
}

beforeEach(() => {
  takeReports();
});

const SINCE = addDays(TODAY, -READ_DAYS);

it("gives every view the owner has, from one round trip", async () => {
  const recording = connect();

  const { views, screens } = await loadRecurring(TODAY, "us-and-germany");

  expect(views).toEqual(["us", "germany", "combined"]);
  expect(screens?.map(({ view, screen }) => [view, screen.status])).toEqual([
    ["us", "ready"],
    ["germany", "ready"],
    ["combined", "ready"],
  ]);
  expect(recording.serialRoundTrips()).toBe(1);
});

it("asks for rows by date alone, so no name or amount is in an address", async () => {
  const recording = connect();

  await loadRecurring(TODAY, "us-and-germany");

  for (const { table, filters } of recording.requests) {
    expect(filters, table).toEqual(table === "transactions" ? [`posted_on=gte.${SINCE}`] : []);
  }
});

it("reads about three years of rows in one round trip", async () => {
  const visits = Array.from({ length: 4_500 }, (_, index) => ({
    ...STREAM[0],
    id: `visit-${String(index).padStart(5, "0")}`,
    description: "SAMPLE GROCER",
    posted_on: addDays(TODAY, -(index % 900)),
  }));
  const recording = connect([...visits, ...ROWS]);

  const { screens } = await loadRecurring(TODAY, "us-and-germany");

  expect(recording.serialRoundTrips()).toBe(1);
  expect(JSON.stringify(screens)).toContain("SAMPLE POWER CO");
  expect(JSON.stringify(screens)).not.toContain("SAMPLE GROCER");
});

it("goes by a hidden row for how far an account's statements reach", async () => {
  const [seen] = charges("SAMPLE KIOSK", "acct-savings", [["2026-12-14", 500]], { hidden: true });
  connect([...ROWS, seen]);

  const { screens } = await loadRecurring(TODAY, "us-only");

  expect(JSON.stringify(screens)).toContain("Expected Dec 8, not charged");
  expect(JSON.stringify(screens)).not.toContain("KIOSK");
});

it("with US Only, has one view and nothing of a German account", async () => {
  connect();

  const page = await loadRecurring(TODAY, "us-only");

  expect(page.views).toEqual(["us"]);
  expect(page.screens?.map(({ view }) => view)).toEqual(["us"]);
  expect(JSON.stringify(page)).toContain("SAMPLE POWER CO");
  expect(JSON.stringify(page)).not.toMatch(/MUSTER|BEISPIEL|Miete|Girokonto|German|Combined|Euro\b|EUR|€/i);
});

describe("a read that fails", () => {
  it.each([
    ["accounts", "read-accounts"],
    ["categories", "read-categories"],
    ["transactions", "read-recurring-rows"],
  ])("of %s gives no screen rather than an empty one, and is reported by name", async (failingTable, code) => {
    connect(undefined, { failingTable });

    expect(await loadRecurring(TODAY, "us-and-germany")).toEqual({
      views: ["us", "germany", "combined"],
      screens: null,
    });
    const { routes, reported } = takeReports();
    expect(routes).toEqual(["/recurring"]);
    expectReports(reported, [code]);
  });

  it("of the countries setting stops the page", async () => {
    connect();
    const failure = new Error("no setting");

    await expect(loadRecurring(TODAY, Promise.reject(failure))).rejects.toBe(failure);
  });
});

it("gives no screen for a figure too large to hold, and reports it", async () => {
  const huge = Number.MAX_SAFE_INTEGER;
  connect(charges("SAMPLE STREAM", "acct-card", [["2026-10-09", huge], ["2026-11-09", huge], ["2026-12-09", huge]]));

  expect((await loadRecurring(TODAY, "us-only")).screens).toBeNull();
  expect(takeReports().reported).toMatchObject([{ name: "MoneyError", reason: "out-of-range" }]);
});
