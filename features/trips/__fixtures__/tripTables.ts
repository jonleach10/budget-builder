import {
  linkedTables,
  splitRow,
  storedLink,
  storedRow,
  type StoredRow,
} from "@/features/budget/__fixtures__/linkedTables";
import type { StoredTripRow } from "../tripLedger";

/**
 * The spec's worked trip as stored: two months, both countries, and money that came
 * back in a third month. Every name and amount is made up.
 */

const id = (last: number) => `11111111-2222-4333-8444-0000000000${last}`;

export const PORTUGAL = id(10);
/** Has one row, in December, and no trip categories. */
export const MARKET = id(20);
/** Has nothing in it. */
export const LAKE = id(30);
export const [FLIGHTS, LODGING, FOOD] = [id(11), id(12), id(13)];

/** A row in a trip. */
export function inTrip(
  row: StoredRow,
  trip_id: string | null,
  trip_category_id: string | null = null,
): StoredRow & StoredTripRow {
  return { ...row, trip_id, trip_category_id, parts: [] };
}

type PartTrip = readonly [trip_id: string | null, trip_category_id: string | null];

/** A split row whose parts are each in a trip of their own, or in none. */
export function splitInTrips(
  row: StoredRow,
  trips: readonly PartTrip[],
): StoredRow & StoredTripRow {
  return {
    ...row,
    trip_id: null,
    trip_category_id: null,
    parts: row.parts.map((part) => {
      const [trip_id, trip_category_id] = trips[part.position];
      return { ...part, trip_id, trip_category_id };
    }),
  };
}

const flights = storedRow("flights", { postedOn: "2026-09-14", minor: -60000, type: "spending", category: "travel", account: "acct-card" });
const hotel = storedRow("hotel", { postedOn: "2026-10-03", minor: -50000, type: "spending", category: "travel", account: "acct-giro", rate: "1.08" });
const dinner = storedRow("dinner", { postedOn: "2026-10-04", minor: -20000, type: "spending", category: "dining", account: "acct-card" });
const train = storedRow("train", { postedOn: "2026-10-05", minor: -4000, type: "spending", category: "travel", account: "acct-giro", rate: "1.10" });
const friend = storedRow("friend", { postedOn: "2026-11-02", minor: 10000, type: "reimbursement", account: "acct-savings" });

export const ROWS = {
  flights: inTrip(flights, PORTUGAL, FLIGHTS),
  hotel: inTrip(hotel, PORTUGAL, LODGING),
  dinner: inTrip(dinner, PORTUGAL, FOOD),
  train: inTrip(train, PORTUGAL),
  friend: inTrip(friend, null),
  stall: inTrip(
    storedRow("stall", { postedOn: "2026-12-05", minor: -3000, type: "spending", category: "shopping" }),
    MARKET,
  ),
};

/**
 * $37.96 in three parts: $20.00 of it in Portugal's Food, $12.97 in the market trip,
 * and $4.99, which is Personal, in Portugal with no trip category.
 */
export const BILL = splitInTrips(
  splitRow("bill", { postedOn: "2026-10-04", minor: -3796, account: "acct-card" }, [
    ["Picnic", -2000, "groceries"],
    ["Lantern", -1297, "shopping"],
    [null, -499, null],
  ]),
  [
    [PORTUGAL, FOOD],
    [MARKET, null],
    [PORTUGAL, null],
  ],
);

export const PLANS = { [FLIGHTS]: 70000, [LODGING]: 60000, [FOOD]: 20000 };

type Options = {
  rows?: readonly (StoredRow & StoredTripRow)[];
  /** Planned amounts by trip category, in USD minor units. */
  plans?: Readonly<Record<string, number>>;
  countries?: "us-only" | "us-and-germany";
};

/** Every table a trip screen reads. */
export function tripTables({
  rows = Object.values(ROWS),
  plans = PLANS,
  countries = "us-and-germany",
}: Options = {}) {
  const category = (id: string, name: string, position: number) => ({
    id,
    trip_id: PORTUGAL,
    name,
    position,
    planned_minor: plans[id] ?? null,
  });
  return {
    ...linkedTables(rows, [storedLink(ROWS.friend, ROWS.dinner, 10000)]),
    settings: [{ countries }],
    trips: [
      { id: LAKE, name: "Lake Weekend" },
      { id: PORTUGAL, name: "Portugal Trip" },
      { id: MARKET, name: "Winter Market" },
    ],
    trip_categories: [
      category(FLIGHTS, "Flights", 0),
      category(LODGING, "Lodging", 1),
      category(FOOD, "Food", 2),
    ],
  };
}
