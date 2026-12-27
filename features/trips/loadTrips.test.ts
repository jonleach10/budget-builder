import { beforeEach, describe, expect, it, vi } from "vitest";
import { expectReports } from "@/features/monitoring/__fixtures__/expectReports";
import { takeReports } from "@/features/monitoring/__fixtures__/reportsByRoute";
import type { Countries } from "@/features/settings/countries";
import { recordingClient, type RecordingOptions } from "@/lib/__fixtures__/recordingClient";
import {
  BILL,
  inTrip,
  LAKE,
  LODGING,
  MARKET,
  PORTUGAL,
  ROWS,
  tripTables,
} from "./__fixtures__/tripTables";
import { loadTrip, loadTripsList } from "./loadTrips";

const session = vi.hoisted(() => ({ client: null as unknown }));

vi.mock("@/features/auth/requireSession", () => ({
  serverClient: async () => session.client,
}));
vi.mock("@/features/monitoring/report", () => import("@/features/monitoring/__fixtures__/reportsByRoute"));

/** An ID in the right form that no trip has. */
const NO_SUCH_TRIP = "11111111-2222-4333-8444-000000000099";

type Options = Parameters<typeof tripTables>[0];

function connect(options?: Options, recording?: RecordingOptions) {
  const made = recordingClient(tripTables(options), recording);
  session.client = made.client;
  return made;
}

async function pageOf(options?: Options, countries: Countries = "us-and-germany", id = PORTUGAL) {
  connect(options);
  const trip = await loadTrip(id, countries);
  if (trip === null || trip === "missing") throw new Error("Expected the trip.");
  return trip;
}

beforeEach(() => {
  takeReports();
});

describe("a trip's page", () => {
  it("shows the spec's worked example: $1,284.00 across two months and both countries", async () => {
    const { page } = await pageOf();

    expect(page).toMatchObject({
      name: "Portugal Trip",
      subtitle: "4 rows across Sep and Oct 2026.",
      notices: [],
      summary: {
        spent: "$1,284.00",
        beside: "$216.00 left",
        plan: { planned: "$1,500.00", left: { text: "$216.00", over: false } },
      },
      empty: null,
      transactions: 4,
    });
  });

  it("adds up to the same total by trip category and by month", async () => {
    const { page } = await pageOf();

    expect(
      page.categories.map(({ name, spent, plannedInput, left }) => [name, spent, plannedInput, left?.text]),
    ).toEqual([
      ["Flights", "$600.00", "700.00", "$100.00"],
      ["Lodging", "$540.00", "600.00", "$60.00"],
      ["Food", "$100.00", "200.00", "$100.00"],
      ["No Trip Category", "$44.00", "", undefined],
    ]);
    expect(page.months.map(({ name, rows, counted }) => [name, rows, counted])).toEqual([
      ["October 2026", "3 rows", "$684.00"],
      ["September 2026", "1 row", "$600.00"],
    ]);
    // The Left column adds up to $260.00, and the trip has $216.00 left.
    expect(page.leftNote).toBe(
      "Left for the trip is the plan minus everything counted, including $44.00 with no planned amount.",
    );
  });

  it("lists each row newest first, with its euros, and what came back under its payment", async () => {
    const { page } = await pageOf();

    const [october] = page.months;
    expect(
      october.lines.map(({ title, amount, original, counted, paidBack }) => [title, amount, original, counted, paidBack]),
    ).toEqual([
      ["SAMPLE TRAIN", "-$44.00", "-€40.00", "$44.00", []],
      ["SAMPLE DINNER", "-$200.00", null, "$100.00", ["Paid back $100.00 on Nov 2, Sandbox Savings"]],
      ["SAMPLE HOTEL", "-$540.00", "-€500.00", "$540.00", []],
    ]);
  });

  it("is only a total without planned amounts, and says how to plan", async () => {
    const { page } = await pageOf({ plans: {} });

    expect(page.summary).toMatchObject({
      spent: "$1,284.00",
      beside: "across 4 rows",
      hint: "Enter a planned amount for a trip category to see what's left.",
      plan: null,
      countedRows: "4",
    });
    expect(page.leftNote).toBeNull();
  });

  it("can be over its plan", async () => {
    const { page } = await pageOf({ plans: { [ROWS.flights.trip_category_id as string]: 50000 } });

    expect(page.summary).toMatchObject({
      beside: "$784.00 over",
      plan: { left: { text: "-$784.00", over: true }, used: { percent: 100, label: "257% used" } },
    });
    expect(page.categories[0].left).toEqual({ text: "-$100.00", over: true });
  });

  it.each([
    ["in review", { type: null, category_id: null }, "Needs Review"],
    ["Spending with no category", { category_id: null }, "Needs Review"],
    ["Personal now", { type: "personal", category_id: null }, "Personal"],
    ["a reimbursement now", { type: "reimbursement", category_id: null }, "Reimbursement"],
  ])("lists a row that's %s, and leaves it out of the total", async (_name, change, status) => {
    const { page } = await pageOf({ rows: [ROWS.flights, { ...ROWS.train, ...change }] });

    expect(page.summary.spent).toBe("$600.00");
    expect(page.notices).toEqual([
      "1 row isn't in the total. Only Spending rows with a category count.",
    ]);
    expect(page.months[0].lines).toMatchObject([
      { title: "SAMPLE TRAIN", counted: null, status, paidBack: [] },
    ]);
  });

  it("doesn't list a hidden row, and still counts it among the ones a delete changes", async () => {
    const { page } = await pageOf({ rows: [ROWS.flights, { ...ROWS.train, hidden: true }] });

    expect(page).toMatchObject({ subtitle: "1 row in Sep 2026.", notices: [], transactions: 2 });
  });

  it("with US Only, leaves German rows out, says so, and names no hidden account", async () => {
    const back = { ...ROWS.friend, account_id: "acct-giro" };
    const tables = tripTables();
    session.client = recordingClient({
      ...tables,
      reimbursement_links: tables.reimbursement_links.map((link) => ({ ...link, reimbursement: back })),
    }).client;

    const trip = await loadTrip(PORTUGAL, "us-only");
    if (trip === null || trip === "missing") throw new Error("Expected the trip.");

    expect(trip.page).toMatchObject({
      subtitle: "2 rows across Sep and Oct 2026.",
      notices: ["2 rows on hidden accounts aren't in the total or in Left."],
      summary: { spent: "$700.00", beside: "$800.00 left" },
      transactions: 4,
    });
    expect(trip.page.months[0].lines).toMatchObject([
      { title: "SAMPLE DINNER", paidBack: ["Paid back $100.00 on Nov 2"] },
    ]);
    expect(JSON.stringify(trip)).not.toMatch(/HOTEL|TRAIN|Girokonto|€/);
  });

  it("says why there are no rows to show", async () => {
    expect((await pageOf({}, "us-and-germany", LAKE)).page).toMatchObject({
      subtitle: "No rows yet.",
      empty: { title: "No Transactions in This Trip" },
      transactions: 0,
    });
    expect((await pageOf({ rows: [ROWS.hotel] }, "us-only")).page).toMatchObject({
      subtitle: "No rows to show.",
      empty: { title: "No Transactions to Show" },
      transactions: 1,
    });
  });

  it("asks before it deletes a trip category with a row or a plan, a plan of zero too, and not an empty one", async () => {
    const asks = async (options: Options) =>
      (await pageOf(options)).page.ordered.map(({ name, asksBeforeDelete }) => [name, asksBeforeDelete]);
    const hidden = { ...ROWS.flights, hidden: true };

    expect(await asks({ rows: [ROWS.flights], plans: { [LODGING]: 0 } })).toEqual([
      ["Flights", true],
      ["Lodging", true],
      ["Food", false],
    ]);
    expect((await asks({ rows: [hidden], plans: {} }))[0]).toEqual(["Flights", true]);
  });

  it("gives Edit Row the bank rows on shown accounts, hidden ones too, and the budget's categories", async () => {
    const rows = [ROWS.flights, ROWS.hotel, { ...ROWS.train, account_id: "acct-card", hidden: true }];
    const { lines, categories } = await pageOf({ rows }, "us-only");

    expect(lines.map(({ id }) => id)).toEqual(["train", "flights"]);
    expect(categories).toContainEqual({ id: "cat-dining", name: "Dining" });
  });
});

describe("a split charge", () => {
  it("has only the parts that are in the trip there, and is one row", async () => {
    const { page, lines } = await pageOf({ rows: [ROWS.flights, BILL] });

    expect(page).toMatchObject({
      subtitle: "2 rows across Sep and Oct 2026.",
      summary: { spent: "$620.00" },
      notices: ["1 part isn't in the total. Only Spending rows with a category count."],
      transactions: 2,
    });
    expect(page.months[0].lines).toMatchObject([
      { id: "bill-part-0", rowId: "bill", title: "Picnic", bankText: "SAMPLE BILL", tripCategory: "Food", counted: "$20.00" },
      { id: "bill-part-2", rowId: "bill", title: "SAMPLE BILL", counted: null, status: "Personal" },
    ]);
    expect(lines.find(({ id }) => id === "bill")?.split?.parts).toHaveLength(3);
  });

  it("has its other part in the other trip", async () => {
    const { page } = await pageOf({ rows: [ROWS.stall, BILL] }, "us-and-germany", MARKET);

    expect(page.summary.spent).toBe("$42.97");
    expect(page.months.map(({ lines }) => lines.map(({ title }) => title))).toEqual([
      ["SAMPLE STALL"],
      ["Lantern"],
    ]);
  });

  it("that's stored wrong and is in no trip closes none", async () => {
    const wrong = {
      ...BILL,
      id: "wrong",
      parts: BILL.parts.slice(1).map((part) => ({ ...part, trip_id: null, trip_category_id: null })),
    };

    expect((await pageOf({ rows: [ROWS.flights, wrong] })).page.summary.spent).toBe("$600.00");
  });
});

describe("the trips list", () => {
  it("goes by each trip's newest row, and ends with the trips that have none", async () => {
    connect();

    expect(await loadTripsList("us-and-germany")).toEqual({
      subtitle: "3 trips, newest row first.",
      notice: null,
      trips: [
        { id: MARKET, name: "Winter Market", rows: "1 row", months: "Dec 2026", newest: "Dec 5", spent: "$30.00", planned: null, left: null },
        {
          id: PORTUGAL,
          name: "Portugal Trip",
          rows: "4 rows",
          months: "Sep and Oct 2026",
          newest: "Oct 5",
          spent: "$1,284.00",
          planned: "$1,500.00",
          left: { text: "$216.00", over: false },
        },
        { id: LAKE, name: "Lake Weekend", rows: "No rows", months: null, newest: null, spent: "$0.00", planned: null, left: null },
      ],
    });
  });

  it("with US Only, leaves German rows out of each total and says so", async () => {
    connect();

    const list = await loadTripsList("us-only");

    expect(list?.notice).toBe("Rows on hidden accounts aren't in these totals.");
    expect(list?.trips[1]).toMatchObject({ spent: "$700.00", newest: "Oct 4", rows: "2 rows" });
  });

  it("counts a split row once in each trip its parts are in", async () => {
    connect({ rows: [BILL] });

    const list = await loadTripsList("us-and-germany");

    expect(list?.trips.map(({ name, rows, spent }) => [name, rows, spent])).toEqual([
      ["Portugal Trip", "1 row", "$20.00"],
      ["Winter Market", "1 row", "$12.97"],
      ["Lake Weekend", "No rows", "$0.00"],
    ]);
  });
});

describe("the reads", () => {
  it.each([
    ["the list", () => loadTripsList("us-only")],
    ["a trip", () => loadTrip(PORTUGAL, "us-only")],
  ])("of %s take one round trip, and ask by ID and type alone", async (_name, load) => {
    const recording = connect({ rows: [...Object.values(ROWS), BILL] });

    await load();

    expect(recording.serialRoundTrips()).toBe(1);
    for (const { filters } of recording.requests) {
      expect(filters.join(" ")).toMatch(/^$|^(or=\(trip_id\.[\w.-]+,type\.eq\.split\)|trip_id=eq\.[\w-]+)$/);
    }
  });

  it("of the list hold no row's text", async () => {
    const recording = connect();

    await loadTripsList("us-only");

    const [rows] = recording.requests.filter(({ table }) => table === "transactions");
    expect(rows.columns).not.toMatch(/description|purpose|bank_/);
  });

  it("aren't made for an address that can't be a trip's, and find a trip that's gone missing", async () => {
    const recording = connect();
    expect(await loadTrip("SAMPLE", "us-only")).toBe("missing");
    expect(recording.requests).toEqual([]);

    expect(await loadTrip(NO_SUCH_TRIP, "us-only")).toBe("missing");
  });

  it.each([
    ["trips", "read-trips"],
    ["trip_categories", "read-trip-categories"],
    ["transactions", "read-trip-rows"],
    ["reimbursement_links", "read-reimbursement-links"],
    ["accounts", "read-accounts"],
    ["categories", "read-categories"],
  ])("report a failed read of %s by name, for both screens", async (failingTable, code) => {
    connect({}, { failingTable });

    expect(await loadTripsList("us-only")).toBeNull();
    const list = takeReports();
    expect(list.routes).toEqual(["/trips"]);
    expectReports(list.reported, [code]);

    expect(await loadTrip(PORTUGAL, "us-only")).toBeNull();
    const trip = takeReports();
    expect(trip.routes).toEqual(["/trips/[id]"]);
    expectReports(trip.reported, [code]);
  });
});

it("a row that's in no trip is on no page", async () => {
  const { page } = await pageOf({ rows: [ROWS.flights, inTrip(ROWS.train, null)] });

  expect(page.summary.spent).toBe("$600.00");
});
