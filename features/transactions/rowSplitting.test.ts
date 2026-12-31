import { describe, expect, it } from "vitest";
import {
  linkedTables,
  splitRow,
  storedRow,
} from "@/features/budget/__fixtures__/linkedTables";
import type { NamedLink } from "@/features/reimbursements/readLinks";
import { readSplitShops } from "@/features/splits/splitShops";
import { recordingClient } from "@/lib/__fixtures__/recordingClient";
import { splitFactsFrom, splitsFromRow, splittingOf, type SplitFacts } from "./rowSplitting";
import type { TransactionLine, TransactionsRow } from "./transactionsScreenData";

const CHARGE = { postedOn: "2026-10-16", amount: { minor: -3796, currency: "USD" } };

/** Only what decides whether a row can be split. */
function line(extra: Partial<TransactionLine> = {}): TransactionLine {
  return {
    type: "spending",
    hidden: false,
    paired: false,
    charge: CHARGE,
    ...extra,
  } as TransactionLine;
}

const charge = (minor: number) => ({ ...CHARGE, amount: { minor, currency: "USD" } });

describe("splittingOf", () => {
  it.each<[string, Partial<TransactionLine>, ReturnType<typeof splittingOf>]>([
    ["Spending", {}, "new"],
    ["Personal", { type: "personal" }, "new"],
    ["no type yet", { type: null }, "new"],
    ["a refund", { charge: charge(2000) }, "new"],
    ["two cents", { charge: charge(-2) }, "new"],
    ["one cent", { charge: charge(-1) }, null],
    ["income", { type: "income" }, null],
    ["a transfer", { type: "transfer" }, null],
    ["Saved", { type: "saved" }, null],
    ["a reimbursement", { type: "reimbursement" }, null],
    ["a hidden row", { hidden: true }, null],
    ["a row in a pair", { type: null, paired: true }, null],
    ["a payment that was paid back", { isPaidBack: true }, "paid-back"],
    ["income that was a payment once", { type: "income", isPaidBack: true }, null],
    ["a split row", { type: "split", split: { parts: [] } }, "edit"],
    ["a hidden split row", { type: "split", split: { parts: [] }, hidden: true }, null],
    ["a split row whose parts weren't read, as in Review", { type: "split" }, null],
  ])("for %s", (_name, extra, splitting) => {
    expect(splittingOf(line(extra))).toBe(splitting);
  });
});

describe("splitsFromRow", () => {
  it("puts the button on a split row, and on any row of a shop that was split before", () => {
    expect(splitsFromRow(line())).toBe(false);
    expect(splitsFromRow(line({ shopWasSplit: true }))).toBe(true);
    expect(splitsFromRow(line({ type: "split", split: { parts: [] } }))).toBe(true);
    expect(splitsFromRow(line({ shopWasSplit: true, isPaidBack: true }))).toBe(false);
    expect(splitsFromRow(line({ shopWasSplit: true, type: "income" }))).toBe(false);
  });
});

describe("splitFactsFrom", () => {
  const row = {
    id: "bill",
    postedOn: CHARGE.postedOn,
    amount: CHARGE.amount,
    base: CHARGE.amount,
    description: "Sample Bill",
  } as TransactionsRow;
  const link = (type: string, hidden = false) =>
    ({ paymentId: "bill", reimbursement: { type, hidden } }) as NamedLink;
  const facts = (links: NamedLink[], shops: string[] = []): SplitFacts =>
    splitFactsFrom(links, new Set(shops))(row);

  it("gives the bank's own charge, and says nothing else of an ordinary row", () => {
    expect(facts([])).toEqual({ charge: CHARGE });
  });

  it("knows a payment by its link, also while the reimbursement is hidden", () => {
    expect(facts([link("reimbursement")]).isPaidBack).toBe(true);
    expect(facts([link("reimbursement", true)]).isPaidBack).toBe(true);
    // Changed to Income since, so its link counts for nothing and doesn't stop a split.
    expect(facts([link("income")]).isPaidBack).toBeUndefined();
  });

  it("knows a shop that was split before by its merchant key", () => {
    expect(facts([], ["description:SAMPLE BILL"]).shopWasSplit).toBe(true);
    expect(facts([], ["description:SAMPLE BILLS"]).shopWasSplit).toBeUndefined();
  });
});

describe("readSplitShops", () => {
  it("reads the shops of split rows alone, of any month", async () => {
    const options = { postedOn: "2024-01-05", minor: -2000 };
    const parts = [
      ["A", -1000, "dining"],
      ["B", -1000, null],
    ] as const;
    const { client, requests } = recordingClient(
      linkedTables(
        [
          splitRow("bill", options, parts),
          splitRow("again", options, parts),
          storedRow("coffee", { ...options, type: "spending" }),
        ],
        [],
      ),
    );

    expect([...(await readSplitShops(client))].sort()).toEqual([
      "description:SAMPLE AGAIN",
      "description:SAMPLE BILL",
    ]);
    expect(requests.map(({ filters }) => filters)).toEqual([["type=eq.split"]]);
  });
});
