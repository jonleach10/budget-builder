import { describe, expect, it } from "vitest";
import { expectReports } from "@/features/monitoring/__fixtures__/expectReports";
import { fakeReporter } from "@/features/monitoring/__fixtures__/fakeReporter";
import { REFUSED, replyingClient } from "@/lib/__fixtures__/replyingClient";
import type { TransferStore } from "./confirmTransfer";
import { transferStore } from "./transferStore";

const REQUESTS: [string, (store: TransferStore) => Promise<unknown>, string][] = [
  ["reading the two rows", (store) => store.read(["row-1", "row-2"]), "read-transfer-rows"],
  ["pairing them", (store) => store.pair(["row-1", "row-2"], "pair-1"), "pair-transfer"],
  ["taking the pair back", (store) => store.restore("row-1", "pair-1", null), "undo-transfer-pair"],
];

describe("transferStore", () => {
  it.each(REQUESTS)("reports %s by name alone when it fails", async (_what, ask, code) => {
    const { report, reported } = fakeReporter();

    expect(await ask(transferStore(replyingClient(REFUSED), report))).toBe("failed");
    expectReports(reported, [code]);
  });

  it.each(REQUESTS)("reports nothing when %s finds no row, which changed meanwhile", async (_what, ask) => {
    const { report, reported } = fakeReporter();

    expect(await ask(transferStore(replyingClient({ data: [] }), report))).not.toBe("failed");
    expectReports(reported, []);
  });
});
