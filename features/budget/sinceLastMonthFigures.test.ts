import { beforeEach, describe, expect, it, vi } from "vitest";
import { expectReports } from "@/features/monitoring/__fixtures__/expectReports";
import { takeReports } from "@/features/monitoring/__fixtures__/reportsByRoute";
import type { Countries } from "@/features/settings/countries";
import { recordingClient, type RecordingOptions } from "@/lib/__fixtures__/recordingClient";
import {
  linkedTables,
  splitRow,
  storedLink,
  storedRow,
  type StoredRow,
} from "./__fixtures__/linkedTables";
import { loadOverviewViews } from "./loadScreens";
import { addMonths } from "./months";

/** The Since Last Month card from the stored rows: it always adds up to the Spent tile, and what its read costs. */

const session = vi.hoisted(() => ({ client: null as unknown }));

vi.mock("@/features/auth/requireSession", () => ({
  serverClient: async () => session.client,
}));
vi.mock("@/features/monitoring/report", () => import("@/features/monitoring/__fixtures__/reportsByRoute"));

const [SEPTEMBER, OCTOBER, NOVEMBER] = ["2026-09", "2026-10", "2026-11"];

type Links = ReturnType<typeof storedLink>[];

const german = (id: string, postedOn: string, minor: number, rate: string) =>
  storedRow(id, { postedOn, minor, type: "spending", category: "dining", account: "acct-giro", rate });
const us = (id: string, postedOn: string, minor: number) =>
  storedRow(id, { postedOn, minor, type: "spending", category: "dining" });

/** With a saved rate for the first of September too, which the shared tables don't have. */
function tablesOf(rows: readonly StoredRow[], links: Links) {
  const tables = linkedTables(rows, links);
  const rate = { ...tables.fx_rates[0], rate_date: "2026-09-01" };
  return { ...tables, fx_rates: [rate, ...tables.fx_rates] };
}

function readFrom(rows: readonly StoredRow[], links: Links = []) {
  session.client = recordingClient(tablesOf(rows, links)).client;
}

/** Combined for a month, as seen in November. */
async function combined(month: string, rows: readonly StoredRow[], links: Links = []) {
  readFrom(rows, links);
  const screen = (await loadOverviewViews(month, NOVEMBER)).screens.combined;
  if (screen?.status !== "ready" || screen.sinceLastMonth === null) {
    throw new Error("Expected a ready screen with a comparison.");
  }
  return { spent: screen.spent, card: screen.sinceLastMonth };
}

/** Such as "-$132.36" as -13236. */
const minorOf = (text: string) => Number(text.replace(/[^\d-]/g, ""));

/** The parts, after checking that they add up to the two months' own Spent tiles. */
async function partsIn(rows: readonly StoredRow[], links: Links = []) {
  const { spent, card } = await combined(OCTOBER, rows, links);
  const before = await combined(SEPTEMBER, rows, links);
  if (card.change === null) throw new Error("Expected a change.");
  const parts = card.change.lines.map(({ amount }) => amount);

  const change = minorOf(card.change.amount);
  expect(change).toBe(minorOf(spent) - minorOf(before.spent));
  expect(parts.reduce((total, amount) => total + minorOf(amount), 0)).toBe(change);
  return parts;
}

beforeEach(() => {
  takeReports();
});

describe("the change adds up to Spent", () => {
  const market = german("market", "2026-10-08", -10000, "1.10");

  it("with money paid back later, at the payment's own rate", async () => {
    const hotel = german("hotel", "2026-09-10", -20000, "1.08");
    const friend = storedRow("friend", { postedOn: "2026-10-12", minor: 10000, type: "reimbursement" });
    const links = [storedLink(friend, hotel, 10000, 9259)];

    // €107.41 of the hotel counts, as $116.00. The €100.00 in October is $108.00 at 1.08.
    expect(await partsIn([hotel, friend, market], links)).toEqual(["-$8.00", "+$2.00"]);
  });

  it("with a payment paid back whole, which still gives September a rate", async () => {
    const hotel = german("hotel", "2026-09-10", -20000, "1.08");
    const friend = storedRow("friend", {
      postedOn: "2026-09-12",
      minor: 20000,
      type: "reimbursement",
      account: "acct-giro",
      rate: "1.30",
    });
    const links = [storedLink(friend, hotel, 20000)];

    expect(await partsIn([hotel, friend, market], links)).toEqual(["+$108.00", "+$2.00"]);
  });

  it("with split rows, by their Spending parts, in both countries", async () => {
    const shop = splitRow(
      "shop",
      { postedOn: "2026-09-10", minor: -3000, account: "acct-giro", rate: "1.0837" },
      [
        ["Soap", -1000, "dining"],
        [null, -1000, null],
        ["Socks", -1000, "travel"],
      ],
    );
    const bill = splitRow("bill", { postedOn: "2026-10-16", minor: -3796 }, [
      ["Cloud Storage", -3297, "housing"],
      [null, -499, null],
    ]);

    // Of the shop's $32.51, $10.84 and $10.84 count. €100.00 is $108.37 at its 3251 / 3000.
    expect(await partsIn([shop, bill, market])).toEqual(["+$32.97", "+$86.69", "+$1.63"]);
  });

  it("with rows Spent leaves out in both months", async () => {
    const left = [SEPTEMBER, OCTOBER].flatMap((month) => [
      { ...german(`hidden-${month}`, `${month}-05`, -7700, "1.20"), hidden: true },
      { ...german(`review-${month}`, `${month}-05`, -8800, "1.20"), category_id: null },
      storedRow(`transfer-${month}`, { postedOn: `${month}-06`, minor: -9900, type: "transfer", account: "acct-giro", rate: "1.20" }),
      storedRow(`income-${month}`, { postedOn: `${month}-07`, minor: 500000, type: "income" }),
      storedRow(`saved-${month}`, { postedOn: `${month}-07`, minor: -40000, type: "saved" }),
    ]);
    const counted = [
      german("september", "2026-09-08", -10000, "1.08"),
      us("groceries", "2026-09-09", -5000),
      market,
    ];

    const parts = await partsIn(counted);
    expect(parts).toEqual(["-$50.00", "$0.00", "+$2.00"]);
    expect(await partsIn([...counted, ...left])).toEqual(parts);
    expect((await combined(OCTOBER, [...counted, ...left])).card.review).toBe(
      "1 row in September needs review and isn't counted.",
    );
  });
});

describe("the read of last month's rows", () => {
  const FIRST = addMonths(NOVEMBER, -11);
  const BEFORE = addMonths(NOVEMBER, -12);
  const rows = [us("old", `${BEFORE}-10`, -3000), us("first", `${FIRST}-10`, -4500), us("now", "2026-11-02", -100)];
  /** The trend's first month needs a rate of its own for Combined. */
  const withRate = (failing: RecordingOptions = {}) => {
    const tables = tablesOf(rows, []);
    const rate = { ...tables.fx_rates[0], rate_date: `${FIRST}-01` };
    const recording = recordingClient({ ...tables, fx_rates: [rate, ...tables.fx_rates] }, failing);
    session.client = recording.client;
    return recording;
  };
  const failingRead = { failingFilter: `posted_on=gte.${BEFORE}-01` };

  it("reaches the month before the trend, in the same round trip", async () => {
    const recording = withRate();

    const { screens } = await loadOverviewViews(FIRST, NOVEMBER);

    expect(screens.combined).toMatchObject({
      sinceLastMonth: { change: { amount: "+$15.00" }, message: null },
    });
    expect(recording.serialRoundTrips()).toBe(1);
  });

  it("costs Combined only its card when it fails, says so, and is reported", async () => {
    withRate();
    const working = (await loadOverviewViews(FIRST, NOVEMBER)).screens;
    withRate(failingRead);
    const { screens } = await loadOverviewViews(FIRST, NOVEMBER);

    expect(screens.us).toEqual(working.us);
    expect(screens.germany).toEqual(working.germany);
    expect(screens.combined).toEqual({
      ...working.combined,
      sinceLastMonth: {
        comparedWith: "Combined, compared with November 2025",
        change: null,
        message:
          "November's rows can't be loaded, so there's nothing to compare with. Reload the page to try again.",
        review: null,
      },
    });
    expectReports(takeReports().reported, ["read-month-rows"]);
  });

  it("isn't missed, or reported, with US Only", async () => {
    withRate(failingRead);
    const { screens } = await loadOverviewViews(FIRST, NOVEMBER, "us-only");

    expect(screens.us?.status).toBe("ready");
    expect(takeReports().reported).toEqual([]);
  });
});

describe("the card in the other views", () => {
  const rows = [
    german("september", "2026-09-08", -118000, "1.11"),
    german("october", "2026-10-08", -124500, "1.052"),
    us("us-october", "2026-10-09", -700),
  ];

  it.each<Countries>(["us-only", "us-and-germany"])("isn't there, for %s", async (countries) => {
    readFrom(rows);
    const { screens } = await loadOverviewViews(OCTOBER, NOVEMBER, countries);

    expect(screens.us).toMatchObject({ sinceLastMonth: null });
    if (countries === "us-and-germany") expect(screens.germany).toMatchObject({ sinceLastMonth: null });
  });

  it("sends the browser nothing German with US Only", async () => {
    readFrom(rows);
    const { screens } = await loadOverviewViews(OCTOBER, NOVEMBER, "us-only");

    expect(Object.keys(screens)).toEqual(["us"]);
    expect(JSON.stringify(screens)).not.toMatch(/German|euro|EUR|€|Combined|1\.0520|1,30\d\.\d\d/i);
  });
});
