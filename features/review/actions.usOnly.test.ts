import { beforeEach, describe, expect, it, vi } from "vitest";
import { requireSession, serverClient } from "@/features/auth/requireSession";
import type { StoredTransaction } from "@/features/import/storedTransactions";
import type { RuleStore } from "@/features/rules/ruleChanges";
import type { RuleRow } from "@/features/rules/rules";
import { currentCountries } from "@/features/settings/currentCountries";
import type { RowEditStore } from "@/features/transactions/rowEdits";
import { acceptGroupAction, addRuleFromInboxAction } from "./actions";

// The stores and readers are replaced; the country filter between them is real.
const world = vi.hoisted(() => ({
  rows: [] as unknown[],
  rules: [] as unknown[],
  written: [] as string[][],
}));

vi.mock("@/features/auth/requireSession", () => ({
  requireSession: vi.fn(),
  serverClient: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/features/settings/currentCountries", () => ({
  currentCountries: vi.fn(),
}));
vi.mock("@/features/import/storedTransactions", async (original) => ({
  ...(await original<object>()),
  readStoredTransactions: async () => world.rows,
}));
vi.mock("@/features/budget/loadScreens", async (original) => ({
  ...(await original<object>()),
  readAccounts: async () => [
    { id: "acc-card", name: "Sandbox Card", country: "US" },
    { id: "acc-de", name: "Sandbox Girokonto", country: "DE" },
  ],
  readPairingAccounts: async () => [
    { id: "acc-card", format: "chase-card" },
    { id: "acc-de", format: "commerzbank" },
  ],
  readCategories: async () => [
    { id: "cat-shopping", name: "Shopping", position: 0 },
  ],
}));
vi.mock("@/features/rules/ruleStore", () => ({
  ruleStore: (): RuleStore => ({
    list: async () => world.rules as RuleRow[],
    insert: async (rule) => {
      world.rules = [...world.rules, { ...rule, id: "rule-new" }];
      return { id: "rule-new" };
    },
    update: async () => "done",
    remove: async () => "done",
  }),
}));
vi.mock("@/features/transactions/rowEditStore", () => ({
  rowEditStore: (): RowEditStore => ({
    read: async () => null,
    clearPair: async () => "failed",
    update: async () => "failed",
    // Every row it is sent is in review, so it hands back what it was sent.
    updateInReview: async (ids, type) => {
      if (type !== null) return [];
      world.written.push([...ids]);
      return [...ids];
    },
    undoSort: async () => "failed",
  }),
}));

let nextId = 0;

function row(extra: Partial<StoredTransaction> = {}): StoredTransaction {
  nextId += 1;
  return {
    id: `t${nextId}`,
    accountId: "acc-card",
    fingerprint: `fingerprint-${nextId}`,
    postedOn: "2026-10-03",
    amount: { minor: -4150, currency: "USD" },
    base: { minor: -4150, currency: "USD" },
    description: `PARCELPOINT MKTPL*${nextId}Q`,
    type: null,
    categoryId: null,
    categorySource: null,
    suggestedCategoryId: null,
    note: null,
    hidden: false,
    possibleDuplicate: false,
    transferPairId: null,
    ...extra,
  };
}

const FORM = {
  matchOn: "descriptionStartsWith",
  value: "PARCELPOINT MKTPL",
  type: "spending",
  categoryId: "cat-shopping",
} as const;

beforeEach(() => {
  vi.mocked(requireSession).mockReset();
  vi.mocked(serverClient).mockReset();
  vi.mocked(serverClient).mockResolvedValue(
    {} as Awaited<ReturnType<typeof serverClient>>,
  );
  world.rules = [];
  world.written = [];
  world.rows = [
    row({
      id: "source",
      description: "PARCELPOINT MKTPL*7Q2LM1",
      type: "spending",
      categoryId: "cat-shopping",
      categorySource: "manual",
    }),
    row({ id: "us-row" }),
    row({
      id: "de-row",
      accountId: "acc-de",
      amount: { minor: -4150, currency: "EUR" },
      base: { minor: -4500, currency: "USD" },
    }),
  ];
});

describe("US Only in a rule from the inbox", () => {
  it("sorts no hidden German row when a rule is added with Also sort", async () => {
    vi.mocked(currentCountries).mockResolvedValue("us-only");

    const result = await addRuleFromInboxAction(FORM, "source", true);

    expect(result).toMatchObject({
      ok: true,
      outcome: { undo: { fromNoType: ["us-row"] } },
    });
    expect(world.written.flat()).toEqual(["us-row"]);
  });

  it("sorts the German row too with US and Germany", async () => {
    vi.mocked(currentCountries).mockResolvedValue("us-and-germany");

    const result = await addRuleFromInboxAction(FORM, "source", true);

    expect(result).toMatchObject({ ok: true });
    expect(world.written.flat().sort()).toEqual(["de-row", "us-row"]);
  });

  it("leaves a hidden German row out of the offer's rows a rule would sort", async () => {
    vi.mocked(currentCountries).mockResolvedValue("us-only");

    const result = await acceptGroupAction(["source"], {
      categoryId: "cat-shopping",
    });

    expect(result).toMatchObject({ ok: true, offer: { count: 1 } });
    const offer = (result as { offer: { candidates: { id: string }[] } }).offer;
    expect(offer.candidates.map(({ id }) => id)).toEqual(["us-row"]);
  });

  it("counts the German row in the offer with US and Germany", async () => {
    vi.mocked(currentCountries).mockResolvedValue("us-and-germany");

    const result = await acceptGroupAction(["source"], {
      categoryId: "cat-shopping",
    });

    const offer = (result as { offer: { candidates: { id: string }[] } }).offer;
    expect(offer.candidates.map(({ id }) => id).sort()).toEqual([
      "de-row",
      "us-row",
    ]);
  });
});
