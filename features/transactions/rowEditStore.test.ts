import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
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
    const store = rowEditStore(client);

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

describe("the write to rows in review", () => {
  it("takes both kinds in one update, with either type", async () => {
    const { client, requests } = callRecorder();

    await rowEditStore(client).updateInReview(["a", "b"], ["spending", null], { note: "x" });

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
    const store = rowEditStore(client);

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
      rowEditStore(client).updateInReview(["a"], [], { note: "x" }),
    ).resolves.toEqual([]);
    expect(requests).toEqual([]);
  });
});
