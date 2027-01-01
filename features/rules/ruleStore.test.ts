import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { expectReports } from "@/features/monitoring/__fixtures__/expectReports";
import { fakeReporter, ignoreReports } from "@/features/monitoring/__fixtures__/fakeReporter";
import { recordingClient } from "@/lib/__fixtures__/recordingClient";
import { REFUSED, replyingClient } from "@/lib/__fixtures__/replyingClient";
import type { RuleStore } from "./ruleChanges";
import type { RuleRow } from "./rules";
import { loadRulesScreen } from "./loadRulesScreen";
import { ruleStore } from "./ruleStore";

type Reply = { data?: unknown; error?: { code: string } | null };

function fakeClient(replies: Readonly<Record<string, Reply>>) {
  function from(table: string) {
    const reply = { data: null, error: null, ...replies[table] };
    const builder = {
      select: () => builder,
      insert: () => builder,
      update: () => builder,
      delete: () => builder,
      eq: () => builder,
      single: () => builder,
      then: (resolve: (value: typeof reply) => unknown) => resolve(reply),
    };
    return builder;
  }

  return { from } as unknown as SupabaseClient;
}

const RULE: RuleRow = {
  id: "rule-1",
  match_on: "ppdId",
  value: "000111222",
  position: 0,
  type: "income",
  category_id: null,
};

describe("ruleStore", () => {
  it("is null, not empty, when the read fails", async () => {
    const client = fakeClient({ rules: { error: { code: "57014" } } });

    expect(await ruleStore(client, ignoreReports).list()).toBeNull();
  });

  const NEW_RULE = {
    match_on: "ppdId" as const,
    value: "000111222",
    position: 0,
    type: "income" as const,
    category_id: null,
  };

  it("gives a new rule's ID, so the inbox can undo adding it", async () => {
    const client = fakeClient({ rules: { data: { id: "rule-9" } } });

    expect(await ruleStore(client, ignoreReports).insert(NEW_RULE)).toEqual({ id: "rule-9" });
  });

  it("gives null when an insert fails", async () => {
    const client = fakeClient({ rules: { error: { code: "23514" } } });

    expect(await ruleStore(client, ignoreReports).insert(NEW_RULE)).toBeNull();
  });

  it("reports an update that matched no row", async () => {
    const client = fakeClient({ rules: { data: [] } });

    expect(await ruleStore(client, ignoreReports).update("rule-1", { position: 1 })).toBe(
      "missing",
    );
  });

  it("reports a failed delete", async () => {
    const client = fakeClient({ rules: { error: { code: "42501" } } });

    expect(await ruleStore(client, ignoreReports).remove("rule-1")).toBe("failed");
  });

  const REQUESTS: [string, (store: RuleStore) => Promise<unknown>, unknown, string][] = [
    ["reading the rules", (store) => store.list(), null, "read-rules"],
    ["adding a rule", (store) => store.insert({ ...NEW_RULE, value: "SAMPLE REWE" }), null, "add-rule"],
    ["changing a rule", (store) => store.update("rule-1", { value: "SAMPLE REWE" }), "failed", "change-rule"],
    ["deleting a rule", (store) => store.remove("rule-1"), "failed", "delete-rule"],
  ];

  it.each(REQUESTS)("sends a report of %s by name alone when it fails", async (_what, ask, answer, code) => {
    const { report, reported } = fakeReporter();

    expect(await ask(ruleStore(replyingClient(REFUSED), report))).toEqual(answer);
    expectReports(reported, [code]);
  });

  it("sends no report when a rule is gone", async () => {
    const { report, reported } = fakeReporter();
    const store = ruleStore(replyingClient({ data: [] }), report);

    expect(await store.update("rule-1", { position: 1 })).toBe("missing");
    expect(await store.remove("rule-1")).toBe("missing");
    expectReports(reported, []);
  });
});

const THIS_MONTH = "2026-11";
const BOTH = "us-and-germany";

const ACCOUNTS = [
  { id: "acct-us", name: "Sandbox Checking", country: "US" },
  { id: "acct-de", name: "Sandbox Girokonto", country: "DE" },
];

let nextId = 0;

/** A synthetic transaction, with the columns the share must never read. */
function transaction(overrides: Record<string, unknown> = {}) {
  nextId += 1;
  return {
    id: `txn-${String(nextId).padStart(5, "0")}`,
    account_id: "acct-us",
    posted_on: "2026-11-10",
    type: "spending",
    category_id: "cat-groceries",
    category_source: "rule",
    hidden: false,
    amount_minor: -1250,
    description: "SYNTHETIC SHOP",
    ...overrides,
  };
}

function many(count: number, overrides: Record<string, unknown> = {}) {
  return Array.from({ length: count }, () => transaction(overrides));
}

const NO_CATEGORY = { category_id: null, category_source: null };

function screenClient(transactions: readonly Record<string, unknown>[] = []) {
  return recordingClient({
    rules: [RULE],
    categories: [
      { id: "b", name: "Dining", position: 1 },
      { id: "a", name: "Groceries", position: 0 },
    ],
    accounts: ACCOUNTS,
    transactions,
  });
}

describe("loadRulesScreen", () => {
  it("lists categories in position order for the rule form", async () => {
    const screen = await loadRulesScreen(screenClient().client, THIS_MONTH, BOTH);

    expect(screen?.idRules.map(({ id }) => id)).toEqual(["rule-1"]);
    expect(screen?.categories.map(({ name }) => name)).toEqual([
      "Groceries",
      "Dining",
    ]);
  });

  it.each(["rules", "categories"])(
    "is null when reading %s fails",
    async (table) => {
      const { client } = recordingClient(
        { rules: [], categories: [], transactions: [] },
        { failingTable: table },
      );

      expect(await loadRulesScreen(client, THIS_MONTH, BOTH)).toBeNull();
    },
  );

  it("splits each month's categorized Spending by where the category came from", async () => {
    const screen = await loadRulesScreen(
      screenClient([
        ...many(3, { category_source: "rule" }),
        ...many(2, { category_source: "history" }),
        ...many(1, { category_source: "bank-type" }),
        ...many(2, { category_source: "manual" }),
        ...many(1, { posted_on: "2026-10-03", category_source: "manual" }),
      ]).client,
      THIS_MONTH,
      BOTH,
    );

    expect(screen?.share?.months[0]).toEqual({
      month: "2026-11",
      counted: 8,
      sorted: 6,
      percents: { sorted: 75, rule: 38, pastCategory: 25, bankType: 13, manual: 25 },
    });
    expect(screen?.share?.months[1]).toMatchObject({ counted: 1, sorted: 0 });
  });

  it("counts only Spending rows with a category, and leaves out hidden rows and rows in review", async () => {
    const screen = await loadRulesScreen(
      screenClient([
        transaction({ category_source: "rule" }),
        transaction({ hidden: true, category_source: "rule" }),
        transaction({ type: null, ...NO_CATEGORY }),
        transaction({ type: "spending", ...NO_CATEGORY }),
        transaction({ type: "income", ...NO_CATEGORY }),
        transaction({ type: "transfer", ...NO_CATEGORY }),
      ]).client,
      THIS_MONTH,
      BOTH,
    );

    expect(screen?.share?.months[0]).toMatchObject({ counted: 1, sorted: 1 });
  });

  it("says a month has nothing to count rather than 0%", async () => {
    const screen = await loadRulesScreen(
      screenClient([transaction({ posted_on: "2026-10-03" })]).client,
      THIS_MONTH,
      BOTH,
    );

    expect(screen?.share?.months[0]).toMatchObject({ counted: 0, percents: null });
    expect(screen?.share?.anyCounted).toBe(true);
  });

  it("reads only the account, posted date, type and category source of the 12 months' rows", async () => {
    const recorder = screenClient([transaction()]);

    await loadRulesScreen(recorder.client, THIS_MONTH, BOTH);

    const reads = recorder.requests.filter(({ table }) => table === "transactions");
    expect(reads.length).toBeGreaterThan(0);
    expect(new Set(reads.map(({ columns }) => columns))).toEqual(
      new Set(["account_id, posted_on, type, category_source"]),
    );
    expect(reads[0].filters).toEqual(
      expect.arrayContaining([
        "hidden=eq.false",
        "type=eq.spending",
        "posted_on=gte.2025-12-01",
        "posted_on=lt.2026-12-01",
      ]),
    );
  });

  it("reads every page", async () => {
    const screen = await loadRulesScreen(
      screenClient(many(2500)).client,
      THIS_MONTH,
      BOTH,
    );

    expect(screen?.share?.months[0].counted).toBe(2500);
  });

  it.each(["transactions", "accounts"])(
    "still shows the rules when the share's %s can't be read",
    async (table) => {
      const { client } = recordingClient(
        { rules: [RULE], categories: [], accounts: ACCOUNTS, transactions: [transaction()] },
        { failingTable: table },
      );

      const screen = await loadRulesScreen(client, THIS_MONTH, BOTH);

      expect(screen?.idRules).toHaveLength(1);
      expect(screen?.share).toBeNull();
    },
  );

  // 9 of 10 US rows sorted by the app, and 3 of 10 German ones.
  const BOTH_COUNTRIES = [
    ...many(9, { category_source: "rule" }),
    ...many(1, { category_source: "manual" }),
    ...many(3, { account_id: "acct-de", category_source: "rule" }),
    ...many(7, { account_id: "acct-de", category_source: "manual" }),
  ];

  it.each([
    ["us-only", 9, 10, 90],
    ["us-and-germany", 12, 20, 60],
    // Not chosen yet shows everything, as on every other screen.
    [null, 12, 20, 60],
  ] as const)(
    "with %s, counts rows on the shown accounts alone",
    async (countries, sorted, counted, percent) => {
      const screen = await loadRulesScreen(
        screenClient(BOTH_COUNTRIES).client,
        THIS_MONTH,
        countries,
      );

      expect(screen?.share?.months[0]).toMatchObject({
        sorted,
        counted,
        percents: { sorted: percent },
      });
    },
  );

  it("with US Only and rows on German accounts alone, has nothing to count", async () => {
    const screen = await loadRulesScreen(
      screenClient([transaction({ account_id: "acct-de" })]).client,
      THIS_MONTH,
      "us-only",
    );

    expect(screen?.share?.anyCounted).toBe(false);
  });

  it("reads the accounts alongside the rows, in one round trip", async () => {
    const recorder = screenClient(BOTH_COUNTRIES);

    await loadRulesScreen(recorder.client, THIS_MONTH, "us-only");

    expect(recorder.serialRoundTrips()).toBe(1);
  });

  it("fails on a failed countries read, rather than counting hidden rows", async () => {
    await expect(
      loadRulesScreen(
        screenClient(BOTH_COUNTRIES).client,
        THIS_MONTH,
        Promise.reject(new Error("Couldn't read settings.")),
      ),
    ).rejects.toThrow("Couldn't read settings.");
  });
});
