import { describe, expect, it } from "vitest";
import { recordingClient } from "@/lib/__fixtures__/recordingClient";
import { ReadRowsError } from "@/lib/readAllRows";
import { fakeImportClient } from "./__fixtures__/fakeImportClient";
import { readConfirmedRows } from "./confirmedRows";

function row(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    description: `SYNTHETIC SHOP ${id}`,
    ppd_id: null,
    ordering_party_id: null,
    category_id: "category-1",
    category_source: "manual",
    type: "spending",
    ...overrides,
  };
}

describe("readConfirmedRows", () => {
  it("reads only rows whose category the owner confirmed, with the merchant's fields", async () => {
    const { client } = fakeImportClient({
      transactions: [
        row("a", { ppd_id: "PPD-1" }),
        row("b", { category_source: "rule" }),
        row("c", { ordering_party_id: "DE00ZZZ00001234567" }),
        row("d", { category_source: null, category_id: null }),
      ],
    });

    await expect(readConfirmedRows(client)).resolves.toEqual([
      {
        description: "SYNTHETIC SHOP a",
        ppdId: "PPD-1",
        orderingPartyId: undefined,
        categoryId: "category-1",
        categorySource: "manual",
        type: "spending",
      },
      {
        description: "SYNTHETIC SHOP c",
        ppdId: undefined,
        orderingPartyId: "DE00ZZZ00001234567",
        categoryId: "category-1",
        categorySource: "manual",
        type: "spending",
      },
    ]);
  });

  it("reads a split row too, which has no category of its own", async () => {
    const split = row("bill", { type: "split", category_id: null, category_source: null });
    const { client } = fakeImportClient({ transactions: [split] });

    await expect(readConfirmedRows(client)).resolves.toMatchObject([
      { description: "SYNTHETIC SHOP bill", type: "split", categoryId: null },
    ]);
  });

  it("reads every page", async () => {
    const rows = Array.from({ length: 1500 }, (_, index) =>
      row(String(index).padStart(4, "0")),
    );
    const { client } = fakeImportClient({ transactions: rows });

    await expect(readConfirmedRows(client)).resolves.toHaveLength(1500);
  });

  it("reads the pages after the first at once", async () => {
    const rows = Array.from({ length: 4500 }, (_, index) =>
      row(String(index).padStart(4, "0")),
    );
    const recorder = recordingClient({ transactions: rows });

    await expect(readConfirmedRows(recorder.client)).resolves.toHaveLength(4500);
    expect(recorder.requests).toHaveLength(5);
    expect(recorder.serialRoundTrips()).toBe(2);
  });

  it("throws ReadRowsError when a read fails", async () => {
    const { client } = fakeImportClient({ failingTable: "transactions" });

    const failure = await readConfirmedRows(client).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(ReadRowsError);
    // What a report calls it. An import's other failed reads are in importReports.test.ts.
    expect(failure).toMatchObject({ code: "read-confirmed-rows" });
  });
});
