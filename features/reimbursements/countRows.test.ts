import { describe, expect, it } from "vitest";
import { BudgetError } from "@/features/budget/errors";
import { link, payment, reimbursement } from "./__fixtures__/linkedRows";
import { countRows, leftOverIncome } from "./countedAmounts";
import { ReimbursementError } from "./errors";

function usd(minor: number) {
  return { minor, currency: "USD" };
}

const dinner = payment("dinner", { postedOn: "2026-10-10", minor: -20000 });
const friend = reimbursement("friend", { postedOn: "2026-11-03", minor: 25000 });
const salary = { ...friend, id: "salary", type: "income" };
const gift = { ...dinner, id: "gift", type: "personal" };

describe("countRows", () => {
  it("gives each row the amount that its figures use, in order", () => {
    const rows = [friend, gift, dinner, salary];

    expect(
      countRows(rows, [link(friend, dinner, 20000)]).map(
        ({ id, counted, countedBase }) => [id, counted.minor, countedBase.minor],
      ),
    ).toEqual([
      ["friend", 5000, 5000],
      ["gift", -20000, -20000],
      ["dinner", 0, 0],
      ["salary", 25000, 25000],
    ]);
  });

  it("keeps the bank's amount and the row's other fields", () => {
    const [row] = countRows([dinner], [link(friend, dinner, 20000)]);

    expect(row).toEqual({ ...dinner, counted: usd(0), countedBase: usd(0) });
  });

  it("counts a link whose other row isn't in the list", () => {
    const links = [link(friend, dinner, 20000)];

    expect(countRows([dinner], links)[0].counted).toEqual(usd(0));
    expect(countRows([friend], links)[0].counted).toEqual(usd(5000));
  });

  it("gives rows with no links the figures they came with", () => {
    const euros = {
      ...payment("euros", { postedOn: "2026-10-10", minor: -333, currency: "EUR", rate: "1.08" }),
      base: usd(-361),
    };
    for (const row of countRows([euros, dinner, friend, salary, gift], [])) {
      expect(row.counted).toEqual(row.amount);
      expect(row.countedBase).toEqual(row.base);
    }
  });
});

describe("leftOverIncome", () => {
  const dollars = { amounts: "own", currency: "USD" } as const;
  const inUsd = { amounts: "usd" } as const;
  const euros = reimbursement("euros", { postedOn: "2026-11-30", minor: 2000, currency: "EUR", rate: "1.10" });

  it("adds up what's left over on the reimbursements that post in the month", () => {
    const october = reimbursement("october", { postedOn: "2026-10-31", minor: 700 });
    const another = reimbursement("another", { postedOn: "2026-11-01", minor: 300 });
    const rows = countRows(
      [dinner, friend, salary, october, another],
      [link(friend, dinner, 20000)],
    );

    expect(leftOverIncome(rows, "2026-11", dollars)).toEqual(usd(5300));
    expect(leftOverIncome(rows, "2026-10", dollars)).toEqual(usd(700));
  });

  it("uses each row's locked USD amount for Combined", () => {
    const rows = countRows([friend, euros], []);

    expect(leftOverIncome(rows, "2026-11", inUsd)).toEqual(usd(27200));
  });

  it("gives zero in the currency asked for when nothing is left over", () => {
    expect(leftOverIncome([], "2026-11", { amounts: "own", currency: "EUR" })).toEqual({
      minor: 0,
      currency: "EUR",
    });
    expect(leftOverIncome([], "2026-11", inUsd)).toEqual(usd(0));
  });

  it("leaves out a hidden reimbursement", () => {
    const rows = countRows([{ ...friend, hidden: true }], []);

    expect(leftOverIncome(rows, "2026-11", dollars).minor).toBe(0);
  });

  it("refuses a reimbursement in another currency than the one asked for", () => {
    const rows = countRows([friend, euros], []);

    expect(() => leftOverIncome(rows, "2026-11", dollars)).toThrow(
      ReimbursementError,
    );
  });

  it("refuses a month or a date it can't read, so no money drops out", () => {
    const undated = { ...friend, postedOn: "2026-11-31" };

    expect(() => leftOverIncome([], "2026-13", dollars)).toThrow(BudgetError);
    expect(() =>
      leftOverIncome(countRows([undated], []), "2026-11", dollars),
    ).toThrow(BudgetError);
  });
});
