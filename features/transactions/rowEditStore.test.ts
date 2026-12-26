import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { expectReports } from "@/features/monitoring/__fixtures__/expectReports";
import { fakeReporter, ignoreReports } from "@/features/monitoring/__fixtures__/fakeReporter";
import { REFUSED, replyingClient } from "@/lib/__fixtures__/replyingClient";
import type { RowEditStore } from "./rowEdits";
import { rowEditStore } from "./rowEditStore";

/** Writes down each request's calls and answers with no rows. */
function callRecorder() {
  const requests: string[][] = [];
  function from(table: string) {
    const calls = [`from(${table})`];
    const builder: unknown = new Proxy(
      {},
      {
        get(_target, name) {
          if (name === "then") {
            requests.push(calls);
            return (onDone: (value: unknown) => unknown) =>
              Promise.resolve({ data: [], error: null }).then(onDone);
          }
          return (...args: unknown[]) => {
            calls.push(`${String(name)}(${args.map((arg) => JSON.stringify(arg)).join(", ")})`);
            return builder;
          };
        },
      },
    );
    return builder;
  }
  return { client: { from } as unknown as SupabaseClient, requests };
}

const GUARDS = [
  'in("id", ["a","b"])',
  'eq("hidden", false)',
  'is("category_id", null)',
  'is("transfer_pair_id", null)',
];

describe("the write to a row as the screen showed it", () => {
  it("is guarded on the row's type, category and pair", async () => {
    const { client, requests } = callRecorder();
    const store = rowEditStore(client, ignoreReports);

    await store.updateAsShown(
      "a",
      { type: "spending", category_id: "cat-1", transfer_pair_id: null },
      { note: "x" },
    );
    await store.updateAsShown(
      "a",
      { type: null, category_id: null, transfer_pair_id: null },
      { type: "income" },
    );

    expect(requests).toEqual([
      [
        "from(transactions)",
        'update({"note":"x"})',
        'eq("id", "a")',
        'is("transfer_pair_id", null)',
        'eq("type", "spending")',
        'eq("category_id", "cat-1")',
        'select("id")',
      ],
      [
        "from(transactions)",
        'update({"type":"income"})',
        'eq("id", "a")',
        'is("transfer_pair_id", null)',
        'is("type", null)',
        'is("category_id", null)',
        'select("id")',
      ],
    ]);
  });
});

describe("a request that fails", () => {
  const SHOWN = { type: null, category_id: null, transfer_pair_id: null };
  const CHANGES = { note: "SAMPLE REWE 12.50" };
  const REQUESTS: [string, (store: RowEditStore) => Promise<unknown>, unknown, string][] = [
    ["reading the row", (store) => store.read("a"), null, "read-row"],
    ["clearing its pair", (store) => store.clearPair("pair-1"), "failed", "clear-transfer-pair"],
    ["the write", (store) => store.update("a", null, CHANGES), "failed", "change-row"],
    ["the write as shown", (store) => store.updateAsShown("a", SHOWN, CHANGES), "failed", "change-row"],
    ["the write in review", (store) => store.updateInReview(["a"], [null], CHANGES), "failed", "change-review-rows"],
    [
      "undoing a sort",
      (store) => store.undoSort(["a"], { type: "transfer", categoryId: null }, null),
      "failed",
      "undo-rule-sort",
    ],
  ];

  it.each(REQUESTS)("is reported by name alone when it's %s", async (_what, ask, answer, code) => {
    const { report, reported } = fakeReporter();

    expect(await ask(rowEditStore(replyingClient(REFUSED), report))).toEqual(answer);
    expectReports(reported, [code]);
  });

  it.each(REQUESTS)("isn't reported when %s finds no row, which changed meanwhile", async (_what, ask) => {
    const { report, reported } = fakeReporter();

    await ask(rowEditStore(replyingClient({ data: [] }), report));
    expectReports(reported, []);
  });
});

describe("the write to rows in review", () => {
  it("takes both kinds in one update, with either type", async () => {
    const { client, requests } = callRecorder();

    await rowEditStore(client, ignoreReports).updateInReview(["a", "b"], ["spending", null], { note: "x" });

    expect(requests).toEqual([
      [
        "from(transactions)",
        'update({"note":"x"})',
        ...GUARDS,
        'or("type.is.null,type.eq.spending")',
        'select("id")',
      ],
    ]);
  });

  it("takes one kind with that type alone, as before", async () => {
    const { client, requests } = callRecorder();
    const store = rowEditStore(client, ignoreReports);

    await store.updateInReview(["a", "b"], ["spending"], { note: "x" });
    await store.updateInReview(["a", "b"], [null], { note: "x" });

    expect(requests.map((calls) => calls.slice(-2))).toEqual([
      ['eq("type", "spending")', 'select("id")'],
      ['is("type", null)', 'select("id")'],
    ]);
  });

  it("sends nothing for no kind", async () => {
    const { client, requests } = callRecorder();

    await expect(
      rowEditStore(client, ignoreReports).updateInReview(["a"], [], { note: "x" }),
    ).resolves.toEqual([]);
    expect(requests).toEqual([]);
  });
});
