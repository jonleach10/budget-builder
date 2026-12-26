import { describe, expect, it } from "vitest";
import { link, payment, reimbursement } from "./__fixtures__/linkedRows";
import { ReimbursementError } from "./errors";
import { roomLeft, suggestPayments } from "./suggestPayments";

function usd(minor: number) {
  return { minor, currency: "USD" };
}

const dinner = payment("dinner", { postedOn: "2026-10-28", minor: -20000 });
const friend = reimbursement("friend", { postedOn: "2026-11-03", minor: 10000 });

describe("roomLeft", () => {
  it("is the whole payment with no links", () => {
    expect(roomLeft(dinner, [], "friend")).toEqual(usd(20000));
  });

  it("takes off what other reimbursements cover, in the payment's currency", () => {
    const hotel = payment("hotel", { postedOn: "2026-10-10", minor: -20000, currency: "EUR", rate: "1.08" });

    expect(roomLeft(hotel, [link(friend, hotel, 10000, 9259)], "another")).toEqual({
      minor: 10741,
      currency: "EUR",
    });
  });

  it("ignores links to other payments", () => {
    const lunch = payment("lunch", { postedOn: "2026-10-29", minor: -3000 });

    expect(roomLeft(dinner, [link(friend, lunch, 3000)], "another")).toEqual(usd(20000));
  });

  it("leaves out the reimbursement being edited, because its links are replaced", () => {
    const other = reimbursement("other", { postedOn: "2026-11-04", minor: 4000 });
    const links = [link(friend, dinner, 10000), link(other, dinner, 4000)];

    expect(roomLeft(dinner, links, "friend")).toEqual(usd(16000));
  });

  it.each([
    ["is hidden, so unhiding it can't overfill the payment", { hidden: true }, 10000],
    ["is no longer a reimbursement, which holds nothing", { type: "transfer" }, 20000],
    ["has no type, which holds nothing", { type: null }, 20000],
  ])("when the other one %s", (_name, change, room) => {
    const links = [link({ ...friend, ...change }, dinner, 10000)];

    expect(roomLeft(dinner, links, "another")).toEqual(usd(room));
  });

  it("is zero, never negative zero, once the payment is filled", () => {
    const full = reimbursement("full", { postedOn: "2026-11-03", minor: 20000 });

    expect(roomLeft(dinner, [link(full, dinner, 20000)], "another").minor).toBe(0);
  });

  it("is zero for money in, which has nothing to pay back", () => {
    const refund = payment("refund", { postedOn: "2026-10-28", minor: 5000 });

    expect(roomLeft(refund, [], "friend")).toEqual(usd(0));
  });

  it("refuses links that add up to more than the payment, naming no figure", () => {
    expect.assertions(3);
    try {
      roomLeft(dinner, [link(friend, dinner, 20001)], "another");
    } catch (error) {
      expect(error).toBeInstanceOf(ReimbursementError);
      expect(error).toHaveProperty("code", "payment-overfilled");
      expect(String(error)).not.toMatch(/\d|dinner|friend/);
    }
  });
});

describe("suggestPayments", () => {
  function idsFor(
    moneyIn: Parameters<typeof suggestPayments>[0],
    candidates: Parameters<typeof suggestPayments>[1],
    links: Parameters<typeof suggestPayments>[2] = [],
  ) {
    return suggestPayments(moneyIn, candidates, links).map(({ id }) => id);
  }

  it("puts the same currency first, then an exact match, then the newest", () => {
    const candidates = [
      payment("euro-newest", { postedOn: "2026-11-03", minor: -4000, currency: "EUR", rate: "1.25" }),
      // 80.00 EUR at 1.25 is 100.00 USD.
      payment("euro-exact", { postedOn: "2026-10-01", minor: -8000, currency: "EUR", rate: "1.25" }),
      payment("older", { postedOn: "2026-10-20", minor: -20000 }),
      payment("exact", { postedOn: "2026-10-02", minor: -10000 }),
      payment("newer", { postedOn: "2026-10-30", minor: -7000 }),
    ];

    expect(idsFor(friend, candidates)).toEqual([
      "exact",
      "newer",
      "older",
      "euro-exact",
      "euro-newest",
    ]);
  });

  it("matches euros back with dollars at the euros' own rate", () => {
    const euros = reimbursement("euros", { postedOn: "2026-11-03", minor: 10000, currency: "EUR", rate: "1.25" });
    const candidates = [
      // The same number as the euros, but worth 80.00 EUR.
      payment("same-number", { postedOn: "2026-10-30", minor: -10000 }),
      payment("same-value", { postedOn: "2026-10-02", minor: -12500 }),
    ];

    expect(idsFor(euros, candidates)).toEqual(["same-value", "same-number"]);
  });

  it("matches on what's left to pay back, not on the bank's amount", () => {
    const other = reimbursement("other", { postedOn: "2026-10-30", minor: 10000 });
    const newer = payment("newer", { postedOn: "2026-11-01", minor: -9000 });

    expect(idsFor(friend, [newer, dinner], [link(other, dinner, 10000)])).toEqual([
      "dinner",
      "newer",
    ]);
  });

  it("goes by ID when two payments posted on one day", () => {
    const [b, a, c] = ["b", "a", "c"].map((id) =>
      payment(id, { postedOn: "2026-10-28", minor: -20000 }),
    );

    expect(idsFor(friend, [b, a, c])).toEqual(["a", "b", "c"]);
  });

  it.each([
    ["the same day", "2026-11-03", true],
    ["90 days before, across a clock change", "2026-08-05", true],
    ["91 days before", "2026-08-04", false],
    ["the day after", "2026-11-04", false],
  ])("a payment on %s", (_name, postedOn, suggested) => {
    const bill = payment("bill", { postedOn, minor: -20000 });

    expect(idsFor(friend, [bill])).toEqual(suggested ? ["bill"] : []);
  });

  it.each([
    ["it's hidden", { hidden: true }],
    ["it's Personal", { type: "personal" }],
    ["it has no type", { type: null }],
    ["it's a refund", { amount: usd(20000), base: usd(20000) }],
  ])("leaves a payment out when %s", (_name, change) => {
    expect(idsFor(friend, [{ ...dinner, ...change }])).toEqual([]);
  });

  it("leaves out a payment that another reimbursement has filled, hidden or not", () => {
    const full = reimbursement("full", { postedOn: "2026-10-30", minor: 20000 });

    expect(idsFor(friend, [dinner], [link(full, dinner, 20000)])).toEqual([]);
    expect(
      idsFor(friend, [dinner], [link({ ...full, hidden: true }, dinner, 20000)]),
    ).toEqual([]);
  });

  it("still suggests the payment this reimbursement already fills", () => {
    const full = reimbursement("full", { postedOn: "2026-10-30", minor: 20000 });

    expect(idsFor(full, [dinner], [link(full, dinner, 20000)])).toEqual(["dinner"]);
  });

  it("works before the money in has its type, and gives back the rows unchanged", () => {
    const candidates = [dinner];

    const suggested = suggestPayments({ ...friend, type: null }, candidates, []);
    expect(suggested).toEqual([dinner]);
    expect(suggested[0]).toBe(dinner);
  });
});
