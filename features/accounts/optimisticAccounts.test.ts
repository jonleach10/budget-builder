import { describe, expect, it } from "vitest";
import {
  addAccount,
  renameAccount,
  type AccountRow,
  type AccountStore,
  type NewAccountInput,
} from "./accountChanges";
import { buildAccountScreen, type AccountPicker } from "./accountScreenData";
import { shortcutPeriod } from "./period";
import { withAddedAccount, withRenamedAccount } from "./optimisticAccounts";

const CHECKING: AccountRow = {
  id: "acc-checking",
  name: "Joint Checking",
  last_four: "1111",
  format: "chase-bank",
  currency: "USD",
  country: "US",
  is_savings: false,
};
const CARD: AccountRow = {
  id: "acc-card",
  name: "Sample Card",
  last_four: "2222",
  format: "chase-card",
  currency: "USD",
  country: "US",
  is_savings: false,
};
const GIRO: AccountRow = {
  id: "acc-giro",
  name: "Sample Girokonto",
  last_four: "3333",
  format: "commerzbank",
  currency: "EUR",
  country: "DE",
  is_savings: false,
};

const START = [CHECKING, CARD, GIRO];

function byName(a: AccountRow, b: AccountRow): number {
  return a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
}

/** Holds rows the way the accounts table does, with the store's own IDs. */
function memoryStore(start: readonly AccountRow[]) {
  let rows = [...start];
  let next = 0;
  const store: AccountStore = {
    countries: async () => "us-and-germany",
    list: async () => rows,
    insert: async (account) => {
      next += 1;
      const id = `acc-new-${next}`;
      rows = [...rows, { id, ...account }];
      return { id };
    },
    rename: async (id, name) => {
      if (!rows.some((row) => row.id === id)) return "missing";
      rows = rows.map((row) => (row.id === id ? { ...row, name } : row));
      return "done";
    },
  };
  // As loadAccounts hands them to the screen: by name.
  return { store, rows: () => [...rows].sort(byName) };
}

/** Without IDs, which only the server can give an added account. */
function withoutIds(rows: readonly AccountRow[]) {
  return rows.map((row) => ({ ...row, id: "" }));
}

const ADDS: Record<string, NewAccountInput> = {
  "a card": { kind: "chase-card", name: "  Joint Card ", lastFour: " 4444 " },
  "a savings account": { kind: "chase-savings", name: "Rainy Day", lastFour: "5555" },
  "a Girokonto": { kind: "commerzbank-girokonto", name: "Zuhause", lastFour: "6666" },
  "a name first in order": { kind: "chase-checking", name: "Above All", lastFour: "7777" },
  "a blank name": { kind: "chase-card", name: "  ", lastFour: "4444" },
  "a long name": { kind: "chase-card", name: "x".repeat(61), lastFour: "4444" },
  "three digits": { kind: "chase-card", name: "Card", lastFour: "123" },
  "an unknown kind": { kind: "visa", name: "Card", lastFour: "4444" },
  "digits already used for the format": {
    kind: "chase-savings",
    name: "Savings",
    lastFour: "1111",
  },
  "digits used by another format": { kind: "chase-card", name: "Card", lastFour: "1111" },
};

describe("withAddedAccount", () => {
  for (const [name, input] of Object.entries(ADDS)) {
    it(`lists what the server stores: ${name}`, async () => {
      const { store, rows } = memoryStore(START);
      const before = rows();
      await addAccount(store, input);
      const added = rows().map((row) =>
        row.id.startsWith("acc-new") ? { ...row, pending: true as const } : row,
      );

      expect(withoutIds(withAddedAccount(before, input))).toEqual(withoutIds(added));
    });
  }

  it("marks only the added account as pending", () => {
    const shown = withAddedAccount(START, ADDS["a card"]);

    expect(shown.filter((row) => row.pending).map(({ name }) => name)).toEqual([
      "Joint Card",
    ]);
  });

  it("refuses a second pending account with the same digits, as the server would", () => {
    const once = withAddedAccount(START, ADDS["a card"]);

    expect(withAddedAccount(once, ADDS["a card"])).toBe(once);
  });

  it("never changes the list it was given, so dropping the result rolls it back", () => {
    const start = [...START];

    withAddedAccount(start, ADDS["a card"]);

    expect(start).toEqual([CHECKING, CARD, GIRO]);
  });
});

function pickerOf(accounts: readonly AccountRow[], selected: string): AccountPicker {
  const screen = buildAccountScreen({
    accounts,
    accountId: selected,
    rows: [],
    links: [],
    categories: [],
    period: shortcutPeriod("last-3-months", "2026-11-08"),
    today: "2026-11-08",
  });
  if (screen.picker === null) throw new Error("Expected a picker.");
  return screen.picker;
}

const RENAMES: Record<string, { id: string; name: string }> = {
  "a new name": { id: CARD.id, name: "House Card" },
  "a name that moves it first": { id: GIRO.id, name: "  Aaa Giro " },
  "a name that moves it last": { id: CHECKING.id, name: "Zz Checking" },
  "the same name": { id: CARD.id, name: "Sample Card" },
  "a blank name": { id: CARD.id, name: " " },
  "a long name": { id: CARD.id, name: "x".repeat(61) },
  "an account that's gone": { id: "acc-gone", name: "House" },
};

describe("withRenamedAccount", () => {
  for (const [name, rename] of Object.entries(RENAMES)) {
    it(`shows what the server stores: ${name}`, async () => {
      const { store, rows } = memoryStore(START);
      await renameAccount(store, rename.id, rename.name);

      expect(withRenamedAccount(pickerOf(START, CARD.id), rename)).toEqual(
        pickerOf(rows(), CARD.id),
      );
    });
  }

  it("never changes the picker it was given, so dropping the result rolls it back", () => {
    const picker = pickerOf(START, CARD.id);
    const copy = structuredClone(picker);

    withRenamedAccount(picker, RENAMES["a name that moves it first"]);

    expect(picker).toEqual(copy);
  });
});
