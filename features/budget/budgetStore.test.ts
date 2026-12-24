import { describe, expect, it } from "vitest";
import { expectReports } from "@/features/monitoring/__fixtures__/expectReports";
import { fakeReporter } from "@/features/monitoring/__fixtures__/fakeReporter";
import { REFUSED, replyingClient } from "@/lib/__fixtures__/replyingClient";
import type { BudgetStore } from "./budgetChanges";
import { budgetStore } from "./budgetStore";

const WRITE = { month: "2026-10", country: "US", category_id: "cat-1", amount_minor: 1250 } as const;

const REQUESTS: [string, (store: BudgetStore) => Promise<unknown>, unknown, string][] = [
  ["reading a month's amounts", (store) => store.amounts("2026-10", "US"), null, "read-budget-amounts"],
  ["saving amounts", (store) => store.save([WRITE]), "failed", "save-budget-amounts"],
  ["copying amounts", (store) => store.insertMissing([WRITE]), "failed", "copy-budget-amounts"],
];

describe("budgetStore", () => {
  it.each(REQUESTS)("reports %s by name alone when it fails", async (_what, ask, answer, code) => {
    const { report, reported } = fakeReporter();

    expect(await ask(budgetStore(replyingClient(REFUSED), report))).toEqual(answer);
    expectReports(reported, [code]);
  });

  it("reports a read that comes back with nothing, which the screen treats as failed", async () => {
    const { report, reported } = fakeReporter();

    expect(await budgetStore(replyingClient({}), report).amounts("2026-10", "US")).toBeNull();
    expectReports(reported, ["read-budget-amounts"]);
  });

  it("reports nothing when each works", async () => {
    const { report, reported } = fakeReporter();
    const store = budgetStore(replyingClient({ data: [] }), report);

    expect(await store.amounts("2026-10", "US")).toEqual([]);
    expect(await store.save([WRITE])).toBe("done");
    expect(await store.insertMissing([WRITE])).toBe("done");
    expectReports(reported, []);
  });
});
