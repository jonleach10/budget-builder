import { describe, expect, it } from "vitest";
import { classifyImport } from "./classifyImport";
import type { StoredTransaction } from "./storedTransactions";
import type { Transaction } from "./types";

type Side = Pick<
  Transaction,
  "accountId" | "amount" | "bankType" | "transferNumber"
>;

const usd = (minor: number) => ({ minor, currency: "USD" });

const MONEY_OUT: Side = {
  accountId: "bank-1",
  amount: usd(-10000),
  bankType: "DEBIT_CARD",
  transferNumber: "12345678901",
};
const MONEY_IN: Side = {
  accountId: "savings-1",
  amount: usd(10000),
  transferNumber: "12345678901",
};

function row(fingerprint: string, side: Side): Transaction {
  return {
    ...side,
    fingerprint,
    postedOn: "2026-10-10",
    description: "SYNTHETIC SHOP",
  };
}

function stored(
  fingerprint: string,
  side: Side,
  state: Partial<StoredTransaction> = {},
): StoredTransaction {
  return {
    ...row(fingerprint, side),
    id: `id-${fingerprint}`,
    base: side.amount,
    type: null,
    categoryId: null,
    categorySource: null,
    suggestedCategoryId: null,
    note: null,
    hidden: false,
    possibleDuplicate: false,
    transferPairId: null,
    ...state,
  };
}

function classify(transactions: Transaction[], storedNearby: StoredTransaction[]) {
  return classifyImport({
    transactions,
    storedNearby,
    confirmed: [],
    accounts: [
      { id: "bank-1", format: "chase-bank" },
      { id: "savings-1", format: "chase-bank" },
      { id: "card-1", format: "chase-card" },
    ],
    rules: [],
    categories: [],
  });
}

describe("classifyImport with hidden rows", () => {
  it.each([null, "transfer"] as const)(
    "doesn't pair a new row with a hidden one whose type is %s",
    (type) => {
      const { decisions, pairs } = classify(
        [row("out", MONEY_OUT)],
        [stored("in", MONEY_IN, { type, hidden: true })],
      );

      expect(decisions).toEqual([{ type: "spending" }]);
      expect(pairs).toEqual([]);
    },
  );

  it("pairs the same two rows when neither is hidden", () => {
    const { pairs } = classify([row("out", MONEY_OUT)], [stored("in", MONEY_IN)]);

    expect(pairs).toHaveLength(1);
  });

  it("doesn't pair the copy of a hidden row the file repeats", () => {
    const { pairs } = classify(
      [row("out", MONEY_OUT), row("in", MONEY_IN)],
      [stored("in", MONEY_IN, { hidden: true })],
    );

    expect(pairs).toEqual([]);
  });

  it("keeps a sure pair sure beside a hidden duplicate", () => {
    const bank: Side = { accountId: "bank-1", amount: usd(-25000) };
    const { decisions, pairs } = classify(
      [row("pay", { accountId: "card-1", amount: usd(25000), bankType: "Payment" })],
      [
        stored("bank", bank),
        stored("copy", bank, { possibleDuplicate: true, hidden: true }),
      ],
    );

    expect(decisions).toEqual([{ type: "transfer" }]);
    expect(pairs).toEqual([
      {
        moneyOut: { accountId: "bank-1", fingerprint: "bank" },
        moneyIn: { accountId: "card-1", fingerprint: "pay" },
      },
    ]);
  });
});
