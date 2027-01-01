import { randomUUID } from "node:crypto";
import type { PGlite } from "@electric-sql/pglite";
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ignoreReports } from "@/features/monitoring/__fixtures__/fakeReporter";
import { loadPaymentsToChoose } from "@/features/reimbursements/loadPayments";
import { loadTrip, loadTripsList } from "@/features/trips/loadTrips";
import {
  addTripCategory,
  createTrip,
  deleteTrip,
  deleteTripCategory,
  orderTripCategories,
  renameTrip,
  savePlannedAmounts,
} from "@/features/trips/tripChanges";
import { tripStore, type TripStore } from "@/features/trips/tripStore";
import { databaseClient } from "./databaseClient";
import { createTestDatabase, insertTransaction, OTHER, OWNER, withMfa } from "./harness";

/** Trips made by the app's own code, on the real tables. */

const app = vi.hoisted(() => ({ client: null as unknown as SupabaseClient }));

vi.mock("@/features/auth/requireSession", () => ({
  requireSession: async () => undefined,
  serverClient: async () => app.client,
}));
vi.mock("@/features/monitoring/report", () => import("@/features/monitoring/__fixtures__/reportsByRoute"));

const id = (last: string) => `00000000-0000-4000-8000-0000000000${last}`;
const [HOTEL, BILL, FRIEND] = [id("d1"), id("d2"), id("d3")];

let db: PGlite;
let store: TripStore;
let trip: string;

/** A $600.00 hotel in July and a $37.96 bill in August, both Spending, and $100.00 back. */
beforeEach(async () => {
  db = await createTestDatabase();
  const spending = { type: "'spending'", category_id: `'${OWNER.categoryId}'`, category_source: "'manual'" };
  await db.exec(`
    ${insertTransaction(OWNER, "hotel", {
      ...spending,
      id: `'${HOTEL}'`,
      posted_on: "'2026-07-10'",
      amount_minor: "-60000",
      base_amount_minor: "-60000",
    })};
    ${insertTransaction(OWNER, "bill", {
      ...spending,
      id: `'${BILL}'`,
      posted_on: "'2026-08-02'",
      amount_minor: "-3796",
      base_amount_minor: "-3796",
    })};
    ${insertTransaction(OWNER, "friend", {
      id: `'${FRIEND}'`,
      posted_on: "'2026-08-20'",
      amount_minor: "10000",
      base_amount_minor: "10000",
    })}`);
  app.client = databaseClient(db);
  store = tripStore(app.client, ignoreReports);

  const created = await createTrip(store, randomUUID(), "Lake Weekend");
  if (!created.ok) throw new Error(created.message);
  trip = created.tripId;
}, 60_000);

async function categoryId(name: string): Promise<string> {
  const found = (await store.categories(trip))?.find((one) => one.name === name);
  if (found === undefined) throw new Error("Expected the trip category.");
  return found.id;
}

/**
 * The hotel in the trip under Lodging, and both parts of the bill: the first under
 * Food, and a Personal one, which isn't in the total. They're one row to every count.
 */
async function fill(): Promise<{ lodging: string; food: string }> {
  await addTripCategory(store, trip, { name: "Lodging", planned: "700" });
  await addTripCategory(store, trip, { name: "Food", planned: "" });
  const [lodging, food] = [await categoryId("Lodging"), await categoryId("Food")];
  await db.exec(
    `update public.transactions set trip_id = '${trip}', trip_category_id = '${lodging}' where id = '${HOTEL}'`,
  );
  const { error } = await app.client.rpc("set_split", {
    p_transaction_id: BILL,
    p_parts: [
      { amount_minor: -2000, type: "spending", category_id: OWNER.categoryId, note: "Picnic", trip_id: trip, trip_category_id: food },
      { amount_minor: -1796, type: "personal", category_id: null, note: null, trip_id: trip, trip_category_id: null },
    ],
  });
  expect(error).toBeNull();
  return { lodging, food };
}

async function pageNow() {
  const screen = await loadTrip(trip, "us-and-germany");
  if (screen === null || screen === "missing") throw new Error("Expected the trip.");
  return screen.page;
}

describe("a trip on the real tables", () => {
  it("adds up its rows and the Spending part of a split row, in the list and on its page", async () => {
    await fill();

    expect(await pageNow()).toMatchObject({
      subtitle: "2 rows across Jul and Aug 2026.",
      summary: { spent: "$620.00", plan: { planned: "$700.00", left: { text: "$80.00" } } },
      transactions: 2,
    });
    expect(await loadTripsList("us-and-germany")).toMatchObject({
      trips: [{ name: "Lake Weekend", spent: "$620.00", planned: "$700.00", rows: "2 rows", newest: "Aug 2" }],
    });
  });

  it("keeps a plan of zero apart from none, and clears a plan again", async () => {
    const { lodging, food } = await fill();

    expect(await savePlannedAmounts(store, trip, { [lodging]: "", [food]: "0" })).toMatchObject({ ok: true });

    expect((await pageNow()).categories).toMatchObject([
      { name: "Lodging", plannedInput: "", left: null },
      { name: "Food", plannedInput: "0.00", left: { text: "-$20.00", over: true } },
    ]);
  });

  it("changes the order of its categories", async () => {
    const { lodging, food } = await fill();

    expect(await orderTripCategories(store, trip, [food, lodging])).toEqual({ ok: true });
    expect((await pageNow()).ordered.map(({ name }) => name)).toEqual(["Food", "Lodging"]);
  });

  it("leaves a deleted category's rows and parts in the trip, with none", async () => {
    const { food } = await fill();

    expect(
      await deleteTripCategory(store, trip, { id: food, shownTransactions: 1, shownPlannedMinor: null }),
    ).toMatchObject({ ok: true });
    const page = await pageNow();
    expect(page.summary.spent).toBe("$620.00");
    expect(page.categories.map(({ name, spent }) => [name, spent])).toEqual([
      ["Lodging", "$600.00"],
      ["No Trip Category", "$20.00"],
    ]);
  });

  it("loses a category with its planned amount only when that amount was shown", async () => {
    const { lodging } = await fill();
    const shown = { id: lodging, shownTransactions: 1 };

    expect(
      await deleteTripCategory(store, trip, { ...shown, shownPlannedMinor: null }),
    ).toMatchObject({ ok: false });
    expect((await pageNow()).summary.plan).toMatchObject({ planned: "$700.00" });
    expect(
      await deleteTripCategory(store, trip, { ...shown, shownPlannedMinor: 70000 }),
    ).toMatchObject({ ok: true });
    expect((await pageNow()).ordered.map(({ name }) => name)).toEqual(["Food"]);
  });

  it("is deleted with a count that's right, and its rows and parts stay", async () => {
    await fill();

    expect(await deleteTrip(store, trip, 1)).toMatchObject({ ok: false });
    expect(await loadTrip(trip, "us-and-germany")).not.toBe("missing");
    expect(await deleteTrip(store, trip, 2)).toEqual({ ok: true });
    // Sent again after a lost reply.
    expect(await deleteTrip(store, trip, 2)).toEqual({ ok: true });

    expect(await loadTrip(trip, "us-and-germany")).toBe("missing");
    const { rows } = await db.query(`
      select type, trip_id, category_id is null as uncategorized from public.transactions where id = '${HOTEL}'
      union all select type, trip_id, category_id is null from public.transaction_parts where transaction_id = '${BILL}'
      order by type`);
    expect(rows).toEqual([
      { type: "personal", trip_id: null, uncategorized: true },
      { type: "spending", trip_id: null, uncategorized: false },
      { type: "spending", trip_id: null, uncategorized: false },
    ]);
  });

  it("refuses a name that's taken, also when only the database sees it", async () => {
    const other = await createTrip(store, randomUUID(), "Ski Week");
    if (!other.ok) throw new Error(other.message);

    expect(await store.addTrip(randomUUID(), "Lake Weekend")).toBe("duplicate");
    expect(await store.renameTrip(other.tripId, "Lake Weekend")).toBe("duplicate");
    expect(await renameTrip(store, other.tripId, "lake weekend")).toMatchObject({ ok: false });
  });

  it("doesn't tell the next user of the tab that a name is taken, and leaves the first one's trip alone", async () => {
    const tabKey = randomUUID();
    const others = tripStore(databaseClient(db, withMfa(OTHER)), ignoreReports);
    const mine = await createTrip(store, tabKey, "Ski Week");
    const theirs = await createTrip(others, tabKey, "Ski Week");

    expect([mine.ok, theirs.ok]).toEqual([true, true]);
    expect((await others.trips())?.map(({ name }) => name)).toEqual(["Ski Week"]);
    expect((await store.trips())?.filter(({ name }) => name === "Ski Week")).toHaveLength(1);
    // Each of them finds their own again after a lost reply.
    expect(await createTrip(store, tabKey, "Ski Week")).toEqual(mine);
    expect(await createTrip(others, tabKey, "Ski Week")).toEqual(theirs);
  });

  it("can't be changed or seen by another user", async () => {
    await fill();
    const rival = tripStore(databaseClient(db, withMfa(OTHER)), ignoreReports);

    expect(await rival.trips()).toEqual([]);
    expect(await rival.transactionsIn({ tripId: trip })).toBe(0);
    expect(await rival.renameTrip(trip, "Changed")).toBe("missing");
    expect(await rival.removeTrip(trip)).toBe("missing");
    expect(
      await rival.addCategory({ tripId: trip, name: "Food", position: 0, plannedMinor: null }),
    ).toBe("missing");
  });
});

describe("Choose Payment", () => {
  it("offers a trip's payments in one step, and not a trip with none to pay back", async () => {
    await fill();
    await createTrip(store, randomUUID(), "Ski Week");

    const payments = await loadPaymentsToChoose(app.client, FRIEND, "us-and-germany", ignoreReports);

    // The bill is split, and a split payment can't be paid back. The step says so.
    expect(payments?.trips).toEqual([
      { id: trip, name: "Lake Weekend", paymentIds: [HOTEL], notShown: 0, splits: 1 },
    ]);
    expect(payments?.payments.map(({ id }) => id)).toEqual([HOTEL]);
  });
});
