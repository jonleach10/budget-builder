import { describe, expect, it } from "vitest";
import type { ReimbursementLink } from "@/features/reimbursements/countedAmounts";
import { SplitError } from "@/features/splits/errors";
import { screenTables, SEED } from "./__fixtures__/screenTables";
import { BudgetError } from "./errors";
import {
  toBudget,
  toBudgetEntries,
  toLedger,
  type AccountRow,
  type BudgetAmountRow,
  type CategoryRow,
  type TransactionRow,
} from "./rows";

const ACCOUNTS: AccountRow[] = [
  { id: "acc-us", name: "Joint Checking", country: "US" },
  { id: "acc-de", name: "Joint Checking DE", country: "DE" },
];

const CATEGORIES: CategoryRow[] = [
  { id: "cat-groceries", name: "Groceries", position: 0 },
  { id: "cat-dining", name: "Dining", position: 1 },
];

function row(extra: Partial<TransactionRow> = {}): TransactionRow {
  return {
    id: "t1",
    account_id: "acc-us",
    posted_on: "2026-10-03",
    amount_minor: -1250,
    currency: "USD",
    description: "SAMPLE GROCER",
    note: null,
    base_amount_minor: -1250,
    base_currency: "USD",
    type: "spending",
    category_id: "cat-groceries",
    hidden: false,
    ...extra,
  };
}

describe("toLedger", () => {
  it("maps a database row, with its category ID turned into a name", () => {
    expect(toLedger([row()], ACCOUNTS, CATEGORIES, [])).toEqual([
      {
        id: "t1",
        postedOn: "2026-10-03",
        country: "US",
        account: "Joint Checking",
        description: "SAMPLE GROCER",
        note: null,
        amount: { minor: -1250, currency: "USD" },
        base: { minor: -1250, currency: "USD" },
        counted: { minor: -1250, currency: "USD" },
        countedBase: { minor: -1250, currency: "USD" },
        type: "spending",
        category: "Groceries",
      },
    ]);
  });

  // The totals add up what counts, so with this no figure moves until a row is linked.
  it("counts every kind of row at the bank's own amounts while nothing is linked", () => {
    const tables = screenTables(SEED);
    const stored = (tables.transactions as unknown as TransactionRow[]).filter(
      ({ hidden }) => !hidden,
    );
    const ledger = toLedger(stored, tables.accounts, tables.categories, []);

    expect(new Set(stored.map(({ type }) => type)).size).toBe(6);
    expect(ledger.map(({ id, counted, countedBase }) => [id, counted, countedBase])).toEqual(
      stored.map((row) => [
        row.id,
        { minor: row.amount_minor, currency: row.currency },
        { minor: row.base_amount_minor, currency: row.base_currency },
      ]),
    );
  });

  // Every figure is worked out from the ledger, so with this none moves until a row is split.
  it("gives what it gave before splits, field by field, while no row is split", () => {
    const tables = screenTables(SEED);
    const stored = tables.transactions as unknown as TransactionRow[];
    const accounts = new Map<string, AccountRow>(tables.accounts.map((account) => [account.id, account]));
    const names = new Map(tables.categories.map(({ id, name }) => [id, name]));

    const ledger = toLedger(stored, tables.accounts, tables.categories, []);

    expect(ledger).toStrictEqual(
      stored
        .filter(({ hidden }) => !hidden)
        .map((row) => {
          const amount = { minor: row.amount_minor, currency: row.currency };
          const base = { minor: row.base_amount_minor, currency: row.base_currency };
          return {
            id: row.id,
            postedOn: row.posted_on,
            country: accounts.get(row.account_id)?.country,
            account: accounts.get(row.account_id)?.name,
            description: row.description,
            note: row.note,
            amount,
            base,
            counted: amount,
            countedBase: base,
            type: row.type,
            category: names.get(row.category_id ?? "") ?? null,
          };
        }),
    );
  });

  it("puts a split row's parts in its place, each with its own ID, name and category", () => {
    const parts = [
      { id: "p2", position: 1, amount_minor: -250, type: "personal", category_id: null, note: null },
      { id: "p1", position: 0, amount_minor: -1000, type: "spending", category_id: "cat-dining", note: "Soup" },
    ];
    const split = row({ type: "split", category_id: null, note: "Weekly shop", parts });

    const ledger = toLedger([split, row({ id: "t2" })], ACCOUNTS, CATEGORIES, []);

    expect(
      ledger.map(({ id, partId, note, type, category, counted }) => [
        id, partId, note, type, category, counted.minor,
      ]),
    ).toEqual([
      ["t1", "p1", "Soup", "spending", "Dining", -1000],
      ["t1", "p2", "Weekly shop", "personal", null, -250],
      ["t2", undefined, null, "spending", "Groceries", -1250],
    ]);
  });

  it("refuses a split row that was read without its parts, so it's never left out unseen", () => {
    const failure = (): unknown =>
      toLedger([row({ type: "split", category_id: null })], ACCOUNTS, CATEGORIES, []);

    expect(failure).toThrow(SplitError);
    expect(failure).not.toThrow(/SAMPLE|1250/);
  });

  it("keeps a linked payment's bank amount beside what counts, in both currencies", () => {
    const euros = row({
      account_id: "acc-de",
      currency: "EUR",
      amount_minor: -20000,
      base_amount_minor: -21600,
    });
    // Its own locked rate comes with the link. The money back isn't in the list.
    const link: ReimbursementLink = {
      reimbursementId: "elsewhere",
      paymentId: euros.id,
      amountMinor: 10000,
      countedMinor: 9259,
      reimbursement: {
        type: "reimbursement",
        hidden: false,
        amount: { minor: 10000, currency: "USD" },
        base: { minor: 10000, currency: "USD" },
        baseRate: "1",
      },
      payment: {
        type: "spending",
        hidden: false,
        amount: { minor: -20000, currency: "EUR" },
        base: { minor: -21600, currency: "USD" },
        baseRate: "1.08",
      },
    };

    const ledger = toLedger([euros], ACCOUNTS, CATEGORIES, [link]);

    expect(ledger[0]).toMatchObject({
      amount: { minor: -20000, currency: "EUR" },
      base: { minor: -21600, currency: "USD" },
      counted: { minor: -10741, currency: "EUR" },
      countedBase: { minor: -11600, currency: "USD" },
    });
    expect(toBudgetEntries(ledger, "DE")).toMatchObject([
      { amount: { minor: -10741, currency: "EUR" } },
    ]);
  });

  it("keeps the owner's label, as stored", () => {
    const ledger = toLedger([row({ note: "Corner shop" })], ACCOUNTS, CATEGORIES, []);

    expect(ledger[0].note).toBe("Corner shop");
  });

  it("takes a row's country from its account, not from its currency", () => {
    const ledger = toLedger(
      [row({ account_id: "acc-de", currency: "USD" })],
      ACCOUNTS,
      CATEGORIES,
      [],
    );

    expect(ledger[0].country).toBe("DE");
  });

  it("leaves hidden rows out", () => {
    const rows = [row({ id: "shown" }), row({ id: "gone", hidden: true })];

    expect(toLedger(rows, ACCOUNTS, CATEGORIES, []).map(({ id }) => id)).toEqual([
      "shown",
    ]);
  });

  it("gives a row no category when its ID isn't a known category", () => {
    const ledger = toLedger(
      [row({ category_id: "cat-unknown" })],
      ACCOUNTS,
      CATEGORIES,
      [],
    );

    expect(ledger[0].category).toBeNull();
  });

  it("refuses a row whose account is unknown, with no row data in the message", () => {
    const failure = (): unknown =>
      toLedger([row({ account_id: "acc-unknown" })], ACCOUNTS, CATEGORIES, []);

    expect(failure).toThrow(BudgetError);
    expect(failure).not.toThrow(/SAMPLE|1250/);
  });
});

describe("toBudgetEntries", () => {
  it("keeps spending rows with their category", () => {
    const ledger = toLedger([row()], ACCOUNTS, CATEGORIES, []);

    expect(toBudgetEntries(ledger, "US")).toEqual([
      {
        postedOn: "2026-10-03",
        category: "Groceries",
        amount: { minor: -1250, currency: "USD" },
      },
    ]);
  });

  it("keeps a row with no type, with no category, so it counts for review", () => {
    const ledger = toLedger(
      [row({ type: null, category_id: "cat-groceries" })],
      ACCOUNTS,
      CATEGORIES,
      [],
    );

    expect(toBudgetEntries(ledger, "US")).toEqual([
      {
        postedOn: "2026-10-03",
        category: null,
        amount: { minor: -1250, currency: "USD" },
      },
    ]);
  });

  it.each(["income", "transfer", "saved", "personal", "reimbursement"])(
    "leaves out %s rows",
    (type) => {
      const ledger = toLedger(
        [row({ type, category_id: null })],
        ACCOUNTS,
        CATEGORIES,
        [],
      );

      expect(toBudgetEntries(ledger, "US")).toEqual([]);
    },
  );

  it("keeps only the country's rows", () => {
    const ledger = toLedger(
      [
        row({ id: "us" }),
        row({ id: "de", account_id: "acc-de", currency: "EUR" }),
      ],
      ACCOUNTS,
      CATEGORIES,
      [],
    );

    expect(toBudgetEntries(ledger, "DE")).toEqual([
      {
        postedOn: "2026-10-03",
        category: "Groceries",
        amount: { minor: -1250, currency: "EUR" },
      },
    ]);
  });
});

describe("toBudget", () => {
  const amounts: BudgetAmountRow[] = [
    {
      month: "2026-10",
      country: "US",
      category_id: "cat-groceries",
      amount_minor: 45000,
    },
    {
      month: "2026-10",
      country: "DE",
      category_id: "cat-groceries",
      amount_minor: 30000,
    },
    {
      month: "2026-09",
      country: "US",
      category_id: "cat-dining",
      amount_minor: 20000,
    },
  ];

  it("gives the month and country's amounts, by category name", () => {
    expect(toBudget(amounts, "2026-10", "US", CATEGORIES)).toEqual({
      month: "2026-10",
      country: "US",
      amounts: { Groceries: 45000 },
    });
  });

  it("gives no amounts for a month with no rows", () => {
    expect(toBudget(amounts, "2026-11", "DE", CATEGORIES).amounts).toEqual({});
  });

  it("refuses a month that isn't YYYY-MM", () => {
    expect(() => toBudget(amounts, "2026-10-01", "US", CATEGORIES)).toThrow(
      BudgetError,
    );
  });
});
