import { describe, expect, it } from "vitest";
import { linkedTables, storedRow } from "@/features/budget/__fixtures__/linkedTables";
import { REDACTED } from "@/features/import/redact";
import { expectReports } from "@/features/monitoring/__fixtures__/expectReports";
import { recordingClient } from "@/lib/__fixtures__/recordingClient";
import { loadShopBills } from "./loadBills";

/** What the reads of a shop's bills ask for. `supabase/tests/saveSplit.test.ts` checks which rows they give. */

const uuid = (n: number) => `11111111-2222-4333-8444-${String(n).padStart(12, "0")}`;
const CHARGE = uuid(0);

type Texts = { description?: string; ppd_id?: string; ordering_party_id?: string };

const row = (n: number, texts: Texts, postedOn = "2026-11-14") => ({
  ...storedRow(uuid(n), { postedOn, minor: -2000, type: "spending", category: "dining" }),
  ...texts,
});

function record(rows: readonly Record<string, unknown>[]) {
  return recordingClient({ ...linkedTables([], []), transactions: rows });
}

const load = (recording: ReturnType<typeof record>) =>
  loadShopBills(recording.client, CHARGE, "us-and-germany", () => undefined);

describe("the reads of a shop's bills", () => {
  it.each<[string, Texts]>([
    ["bank text", { description: "PRIVATE PERSON RENT" }],
    ["text with a removed number", { description: `PRIVATE PERSON ${REDACTED} RENT` }],
    ["a PPD ID", { description: "OTHER", ppd_id: "PRIVATE-PPD" }],
    ["an Ordering Party ID", { description: "OTHER", ordering_party_id: "PRIVATE-PARTY" }],
  ])("hold nothing of a row but its ID, date and currency in their address: %s", async (_name, texts) => {
    const recording = record([row(0, texts, "2026-12-16"), row(1, texts), row(2, { description: "SHOP" })]);

    expect(await load(recording)).toMatchObject({ rows: [{ id: uuid(0) }, { id: uuid(1) }] });

    // The database's host logs a read's address: the table, the columns and the filters.
    const asked = recording.requests.flatMap(({ table, columns, filters }) => [table, columns, ...filters]);
    expect(asked.join("\n")).not.toMatch(/private|person|rent|redacted|other|shop/i);
    // Each once, because the keys' pages are asked for together.
    expect([...new Set(recording.requests.flatMap(({ filters }) => filters))]).toEqual([
      `id=eq.${CHARGE}`,
      "currency=eq.USD",
      "hidden=eq.false",
      "posted_on=gte.2025-11-15",
      `id=in.(${uuid(0)},${uuid(1)})`,
    ]);
  });

  it("take three trips: the row, the keys, then the shop's rows and parts, 100 at a time", async () => {
    const texts = { description: "SAMPLE STORE" };
    const recording = record([
      row(0, texts, "2026-12-16"),
      ...Array.from({ length: 149 }, (_, index) => row(index + 1, texts)),
    ]);

    expect(await load(recording)).toHaveProperty("rows.length", 150);
    expect(recording.serialRoundTrips()).toBe(3);
    const last = recording.requests.filter(({ wave }) => wave === 3);
    expect(last.map(({ rows }) => rows)).toEqual([100, 50]);
    // Only these bring what the owner typed, and never the bank's text.
    for (const { columns } of last) expect(columns).not.toMatch(/description|ppd_id|ordering_party_id/);
  });

  it("stop after the first for a row that isn't there, or that names no merchant", async () => {
    const none = record([row(1, {})]);
    expect(await load(none)).toBe("missing");
    expect(none.serialRoundTrips()).toBe(1);

    const blank = record([row(0, { description: REDACTED })]);
    expect(await load(blank)).toEqual({ rows: [], parts: [], trips: { choices: [], stored: {}, forNew: null } });
    expect(blank.serialRoundTrips()).toBe(1);
  });

  it("bring the trips beside the row, with the row's own for its new parts", async () => {
    const [lake, city, food] = [uuid(10), uuid(20), uuid(11)];
    const recording = recordingClient({
      ...linkedTables([], []),
      transactions: [{ ...row(0, { description: REDACTED }), trip_id: lake, trip_category_id: food }],
      trips: [
        { id: lake, name: "Lake Weekend" },
        { id: city, name: "City Trip" },
      ],
      trip_categories: [{ id: food, trip_id: lake, name: "Food", position: 0, planned_minor: null }],
    });

    expect(await load(recording)).toMatchObject({
      trips: {
        choices: [
          { id: city, name: "City Trip", categories: [] },
          { id: lake, name: "Lake Weekend", categories: [{ id: food, name: "Food" }] },
        ],
        stored: {},
        forNew: { tripId: lake, tripCategoryId: food },
      },
    });
    expect(recording.serialRoundTrips()).toBe(1);
  });

  it.each([
    ["trips", "read-trips"],
    ["trip_categories", "read-trip-categories"],
  ])("keep the bills when %s can't be read, and report that", async (failingTable, code) => {
    const texts = { description: "SAMPLE STORE" };
    const reported: unknown[] = [];
    const { client } = recordingClient(
      { ...linkedTables([], []), transactions: [row(0, texts, "2026-12-16"), row(1, texts)] },
      { failingTable },
    );

    const bills = await loadShopBills(client, CHARGE, "us-and-germany", (failure) => reported.push(failure));

    expect(bills).toMatchObject({ rows: [{ id: uuid(0) }, { id: uuid(1) }], trips: null });
    expectReports(reported, [code]);
  });

  it("give null when one fails, and report it by name", async () => {
    const reported: unknown[] = [];
    const { client } = recordingClient(
      { ...linkedTables([], []), transactions: [row(0, { description: "SAMPLE STORE" })] },
      { failingFilter: "currency=eq.USD" },
    );

    const bills = await loadShopBills(client, CHARGE, "us-and-germany", (failure) => reported.push(failure));

    expect(bills).toBeNull();
    expectReports(reported, ["read-shop-rows"]);
  });
});
