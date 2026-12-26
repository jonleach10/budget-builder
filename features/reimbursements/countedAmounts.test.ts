import { describe, expect, it } from "vitest";
import { link, payment, reimbursement } from "./__fixtures__/linkedRows";
import { countedAmount, isWaiting, leftOver, linkCounts } from "./countedAmounts";
import { ReimbursementError } from "./errors";

function usd(minor: number) {
  return { minor, currency: "USD" };
}

const dinner = payment("dinner", { postedOn: "2026-10-10", minor: -20000 });
const friend = reimbursement("friend", { postedOn: "2026-10-12", minor: 10000 });

describe("linkCounts", () => {
  it("counts while the reimbursement and its Spending payment both show", () => {
    expect(linkCounts(link(friend, dinner, 10000))).toBe(true);
  });

  it.each([
    ["the reimbursement is hidden", { ...friend, hidden: true }, dinner],
    ["the reimbursement has another type", { ...friend, type: "income" }, dinner],
    ["the reimbursement has no type", { ...friend, type: null }, dinner],
    ["the payment is hidden", friend, { ...dinner, hidden: true }],
    ["the payment is Personal", friend, { ...dinner, type: "personal" }],
    ["the payment has no type", friend, { ...dinner, type: null }],
  ])("doesn't count when %s", (_name, moneyIn, moneyOut) => {
    expect(linkCounts(link(moneyIn, moneyOut, 10000))).toBe(false);
  });
});

describe("countedAmount", () => {
  it("counts a $200 payment with $100 back as $100", () => {
    expect(countedAmount(dinner, [link(friend, dinner, 10000)])).toEqual({
      amount: usd(-10000),
      base: usd(-10000),
    });
  });

  it("takes off every reimbursement linked to the payment, and no other", () => {
    const big = payment("big", { postedOn: "2026-10-10", minor: -30000 });
    const later = reimbursement("later", { postedOn: "2026-11-02", minor: 10000 });

    expect(
      countedAmount(big, [
        link(friend, big, 10000),
        link(later, big, 10000),
        link(friend, dinner, 5000),
      ]).amount,
    ).toEqual(usd(-10000));
  });

  // The stored USD amount is 1 off what the rate gives, so a figure worked out
  // again from the rate would show.
  const stored = {
    ...payment("stored", { postedOn: "2026-10-10", minor: -20000, currency: "EUR", rate: "1.08" }),
    base: usd(-21601),
  };

  it.each([
    ["no links", []],
    ["only a link that doesn't count", [link({ ...friend, hidden: true }, stored, 10000, 9259)]],
  ])("keeps the bank's amount and the stored USD amount with %s", (_name, links) => {
    expect(countedAmount(stored, links)).toEqual({
      amount: { minor: -20000, currency: "EUR" },
      base: usd(-21601),
    });
  });

  it("refuses links that add up to more than the payment, naming no figure", () => {
    expect.assertions(3);
    try {
      countedAmount(dinner, [link(friend, dinner, 10000), link(friend, dinner, 10001)]);
    } catch (error) {
      expect(error).toBeInstanceOf(ReimbursementError);
      expect(error).toHaveProperty("code", "payment-overfilled");
      expect(String(error)).not.toMatch(/\d|dinner|friend/);
    }
  });
});

describe("leftOver", () => {
  const euros = {
    ...reimbursement("euros", { postedOn: "2026-10-12", minor: 11000, currency: "EUR", rate: "1.10" }),
    // 1 off what the rate gives, as above.
    base: usd(12101),
  };

  it("is nothing once links use the whole reimbursement", () => {
    expect(leftOver(friend, [link(friend, dinner, 10000)])).toEqual({
      amount: usd(0),
      base: usd(0),
    });
  });

  it("converts what no link uses at the reimbursement's own rate", () => {
    expect(leftOver(euros, [link(euros, dinner, 9091, 10000)])).toEqual({
      amount: { minor: 1909, currency: "EUR" },
      base: usd(2100),
    });
  });

  it.each([
    ["no links", []],
    ["only a link to a hidden payment", [link(euros, { ...dinner, hidden: true }, 9091, 10000)]],
    ["only a link on another reimbursement", [link(friend, dinner, 10000)]],
  ])("is the whole reimbursement with %s", (_name, links) => {
    expect(leftOver(euros, links)).toEqual({
      amount: { minor: 11000, currency: "EUR" },
      base: usd(12101),
    });
  });

  it("refuses parts that add up to more than the reimbursement, naming no figure", () => {
    expect.assertions(3);
    try {
      leftOver(friend, [link(friend, dinner, 10001)]);
    } catch (error) {
      expect(error).toBeInstanceOf(ReimbursementError);
      expect(error).toHaveProperty("code", "reimbursement-overused");
      expect(String(error)).not.toMatch(/\d|dinner|friend/);
    }
  });
});

describe("isWaiting", () => {
  it.each([
    ["no payment is chosen", friend, [], true],
    ["its payment is hidden", friend, [link(friend, { ...dinner, hidden: true }, 10000)], true],
    ["its payment is Personal", friend, [link(friend, { ...dinner, type: "personal" }, 10000)], true],
    ["a payment is linked", friend, [link(friend, dinner, 10000)], false],
    ["only part of it is linked", friend, [link(friend, dinner, 1)], false],
    ["it's hidden", { ...friend, hidden: true }, [], false],
    ["it isn't a reimbursement", { ...friend, type: "income" }, [], false],
  ])("when %s", (_name, row, links, waiting) => {
    expect(isWaiting(row, links)).toBe(waiting);
  });
});
