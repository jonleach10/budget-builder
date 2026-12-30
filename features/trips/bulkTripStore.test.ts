import { describe, expect, it } from "vitest";
import { expectReports } from "@/features/monitoring/__fixtures__/expectReports";
import { fakeReporter } from "@/features/monitoring/__fixtures__/fakeReporter";
import { REFUSED, replyingClient } from "@/lib/__fixtures__/replyingClient";
import { bulkTripStore, type BulkTripStore } from "./bulkTripStore";

/** What the database does with these is in supabase/tests/tripBulk.test.ts. */

const add = (store: BulkTripStore) => store.add(["a"], null, { tripId: "trip-1", tripCategoryId: null });

describe("bulkTripStore", () => {
  it.each<[string, (store: BulkTripStore) => Promise<unknown>, unknown, string]>([
    ["adding rows", add, "failed", "add-trip-rows"],
    ["reading where rows are", (store) => store.read(["a"]), null, "read-rows-by-id"],
  ])("reports %s by name alone when it fails", async (_what, ask, answer, code) => {
    const { report, reported } = fakeReporter();

    expect(await ask(bulkTripStore(replyingClient(REFUSED), report))).toEqual(answer);
    expectReports(reported, [code]);
  });

  it.each(["transactions_trip_fkey", "transactions_trip_category_fkey"])(
    "doesn't report a trip or trip category that was deleted, by its key: %s",
    async (key) => {
      const { report, reported } = fakeReporter();
      const message = `insert or update on table "transactions" violates foreign key constraint "${key}"`;

      expect(await add(bulkTripStore(replyingClient({ error: { code: "23503", message } }), report))).toBe("trip-gone");
      expectReports(reported, []);
    },
  );
});
