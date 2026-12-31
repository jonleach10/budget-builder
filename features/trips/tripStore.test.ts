import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { expectReports } from "@/features/monitoring/__fixtures__/expectReports";
import { fakeReporter } from "@/features/monitoring/__fixtures__/fakeReporter";
import { DUPLICATE, REFUSED, replyingClient } from "@/lib/__fixtures__/replyingClient";
import { tripStore, type TripStore } from "./tripStore";

/** What the database does with these is in supabase/tests/tripPages.test.ts. */

const NEW_CATEGORY = { tripId: "trip-1", name: "SAMPLE REWE", position: 0, plannedMinor: null };

function askWith(client: SupabaseClient, ask: (store: TripStore) => Promise<unknown>) {
  const { report, reported } = fakeReporter();
  return { answer: ask(tripStore(client, report)), reported };
}

describe("tripStore", () => {
  it.each<[string, (store: TripStore) => Promise<unknown>, unknown, string]>([
    ["reading the trips", (store) => store.trips(), null, "read-trips"],
    ["reading a trip's categories", (store) => store.categories("trip-1"), null, "read-trip-categories"],
    ["counting a trip's transactions", (store) => store.transactionsIn({ tripId: "trip-1" }), null, "read-trip-rows"],
    ["adding a trip", (store) => store.addTrip("trip-1", "SAMPLE REWE"), "failed", "add-trip"],
    ["renaming a trip", (store) => store.renameTrip("trip-1", "SAMPLE REWE"), "failed", "change-trip"],
    ["deleting a trip", (store) => store.removeTrip("trip-1"), "failed", "delete-trip"],
    ["adding a trip category", (store) => store.addCategory(NEW_CATEGORY), "failed", "add-trip-category"],
    ["changing a trip category", (store) => store.updateCategory("cat-1", { position: 1 }), "failed", "change-trip-category"],
    ["deleting a trip category", (store) => store.removeCategory("cat-1"), "failed", "delete-trip-category"],
  ])("reports %s by name alone when it fails", async (_what, ask, answer, code) => {
    const asked = askWith(replyingClient(REFUSED), ask);

    expect(await asked.answer).toEqual(answer);
    expectReports(asked.reported, [code]);
  });

  it.each<[string, (store: TripStore) => Promise<unknown>]>([
    ["a new trip", (store) => store.addTrip("trip-1", "SAMPLE REWE")],
    ["a renamed trip", (store) => store.renameTrip("trip-1", "SAMPLE REWE")],
    ["a new trip category", (store) => store.addCategory(NEW_CATEGORY)],
    ["a renamed trip category", (store) => store.updateCategory("cat-1", { name: "SAMPLE REWE" })],
  ])("doesn't report a name that's taken, for %s", async (_what, ask) => {
    const asked = askWith(replyingClient(DUPLICATE), ask);

    expect(await asked.answer).toBe("duplicate");
    expectReports(asked.reported, []);
  });
});
