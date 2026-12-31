import { describe, expect, it } from "vitest";
import { unlinked } from "./__fixtures__/unlinked";
import { saveBudget, type BudgetStore, type BudgetWrite } from "./budgetChanges";
import { buildBudgetScreen, type ReadyBudgetScreen } from "./budgetScreenData";
import { withSavedAmounts } from "./optimisticBudget";
import type { BudgetAmountRow, CategoryRow, LedgerRow } from "./rows";
import type { BudgetView } from "./screenParams";
import type { ViewData } from "./viewFigures";

const MONTH = "2026-10";

const CATEGORIES: CategoryRow[] = [
  { id: "cat-groceries", name: "Groceries", position: 0 },
  { id: "cat-dining", name: "Dining", position: 1 },
  { id: "cat-gas", name: "Gas", position: 2 },
  { id: "cat-pets", name: "Pets", position: 3 },
];

function ledgerRow(id: string, extra: Partial<LedgerRow> = {}): LedgerRow {
  return unlinked({
    id,
    postedOn: "2026-10-03",
    country: "US",
    account: "Card A",
    description: "SAMPLE GROCER",
    note: null,
    amount: { minor: -4000, currency: "USD" },
    base: { minor: -4000, currency: "USD" },
    type: "spending",
    category: "Groceries",
    ...extra,
  });
}

const LEDGER: LedgerRow[] = [
  ledgerRow("g1"),
  ledgerRow("g2", { amount: { minor: -12345, currency: "USD" }, base: { minor: -12345, currency: "USD" } }),
  ledgerRow("d1", { category: "Dining", amount: { minor: -2599, currency: "USD" }, base: { minor: -2599, currency: "USD" } }),
  ledgerRow("r1", { category: null, type: null }),
  // A refund in Gas: spending can be below zero.
  ledgerRow("refund", { category: "Gas", amount: { minor: 1500, currency: "USD" }, base: { minor: 1500, currency: "USD" } }),
  ledgerRow("de1", {
    country: "DE",
    postedOn: "2026-10-05",
    account: "Girokonto",
    amount: { minor: -4500, currency: "EUR" },
    base: { minor: -5000, currency: "USD" },
  }),
];

function amount(country: "US" | "DE", category_id: string, amount_minor: number, month = MONTH): BudgetAmountRow {
  return { month, country, category_id, amount_minor };
}

const DATASETS: Record<string, BudgetAmountRow[]> = {
  "some amounts saved": [
    amount("US", "cat-groceries", 45000),
    amount("US", "cat-dining", 0),
    amount("DE", "cat-groceries", 30000),
  ],
  "a first month": [],
  "a month to copy into": [amount("US", "cat-groceries", 40000, "2026-09"), amount("DE", "cat-gas", 9000, "2026-09")],
};

const TYPED: Record<string, Record<string, string>>[] = [
  { "new amounts": { "cat-groceries": "500", "cat-dining": "12.50", "cat-gas": "", "cat-pets": "" } },
  { "a cleared saved amount": { "cat-groceries": "", "cat-dining": "0.00", "cat-gas": "", "cat-pets": "" } },
  { "over budget": { "cat-groceries": "100.00", "cat-dining": "1", "cat-gas": "0", "cat-pets": "" } },
  { "nothing changed": { "cat-groceries": "450.00", "cat-dining": "0.00", "cat-gas": "", "cat-pets": "" } },
  { "with spaces and commas": { "cat-groceries": " 1,250.00 ", "cat-dining": "", "cat-gas": "", "cat-pets": "3" } },
  { "only some lines": { "cat-pets": "20" } },
  { "a bad amount": { "cat-groceries": "500", "cat-dining": "abc", "cat-gas": "", "cat-pets": "" } },
  { "a negative amount": { "cat-groceries": "-5", "cat-dining": "", "cat-gas": "", "cat-pets": "" } },
];

function memoryStore(start: readonly BudgetAmountRow[]) {
  let rows = start.map((row) => ({ ...row }));
  const store: BudgetStore = {
    amounts: async (month, country) =>
      rows
        .filter((row) => row.month === month && row.country === country)
        .map(({ category_id, amount_minor }) => ({ category_id, amount_minor })),
    save: async (writes: BudgetWrite[]) => {
      for (const write of writes) {
        rows = [
          ...rows.filter(
            (row) =>
              !(row.month === write.month && row.country === write.country && row.category_id === write.category_id),
          ),
          write,
        ];
      }
      return "done";
    },
    insertMissing: async () => {
      throw new Error("not used by saveBudget");
    },
  };
  return { store, rows: () => rows };
}

function screenOf(view: BudgetView, amounts: readonly BudgetAmountRow[]): ReadyBudgetScreen {
  const data: ViewData = { categories: CATEGORIES, amounts, ledger: LEDGER, rates: { "2026-10-01": "1.08" } };
  const screen = buildBudgetScreen({ month: MONTH, view }, data);
  if (screen.status !== "ready") throw new Error("Expected a ready screen.");
  return screen;
}

describe("withSavedAmounts", () => {
  for (const [dataset, start] of Object.entries(DATASETS)) {
    for (const view of ["us", "germany"] as const) {
      const country = view === "us" ? "US" : "DE";
      for (const [name, typed] of TYPED.flatMap((each) => Object.entries(each))) {
        it(`shows what the server stores: ${name}, ${dataset}, ${view}`, async () => {
          const { store, rows } = memoryStore(start);
          await saveBudget(store, { month: MONTH, country, amounts: typed });

          expect(withSavedAmounts(screenOf(view, start), typed)).toEqual(screenOf(view, rows()));
        });
      }
    }
  }

  it("never changes Combined, which can't be edited", () => {
    const screen = screenOf("combined", DATASETS["some amounts saved"]);

    expect(withSavedAmounts(screen, { "cat-groceries": "1" })).toBe(screen);
  });

  it("changes nothing when one amount would be refused", () => {
    const screen = screenOf("us", DATASETS["some amounts saved"]);

    expect(withSavedAmounts(screen, { "cat-groceries": "500", "cat-dining": "1.234" })).toBe(screen);
  });

  it("never changes the screen it was given, so dropping the result rolls it back", () => {
    const screen = screenOf("us", DATASETS["some amounts saved"]);
    const copy = structuredClone(screen);

    withSavedAmounts(screen, { "cat-groceries": "1", "cat-dining": "", "cat-gas": "7", "cat-pets": "" });

    expect(screen).toEqual(copy);
  });
});

describe("buildBudgetScreen's figures", () => {
  // withSavedAmounts adds up the lines, so the lines must hold every category the totals count.
  for (const [dataset, amounts] of Object.entries(DATASETS)) {
    for (const view of ["us", "germany", "combined"] as const) {
      it(`add up to the totals: ${dataset}, ${view}`, () => {
        const screen = screenOf(view, amounts);
        const money = (minor: number) =>
          new Intl.NumberFormat("en-US", { style: "currency", currency: screen.currency }).format(minor / 100);
        const budgeted = screen.lines.reduce((sum, { figures }) => sum + figures.budgeted, 0);
        const spent = screen.lines.reduce((sum, { figures }) => sum + figures.spent, 0);

        expect(screen.totals.budgeted).toBe(money(budgeted));
        expect(screen.totals.spent).toBe(money(spent));
      });
    }
  }
});
