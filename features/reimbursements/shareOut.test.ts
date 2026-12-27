import { describe, expect, it } from "vitest";
import { sumMinor } from "@/lib/money";
import {
  link,
  payment,
  reimbursement,
  type SampleRow,
} from "./__fixtures__/linkedRows";
import { countRows, type ReimbursementLink } from "./countedAmounts";
import { ReimbursementError } from "./errors";
import { shareOut } from "./shareOut";
import { roomLeft } from "./suggestPayments";

/** The share rule in the trip budgets spec, 4.4, on its worked examples. */

function usd(minor: number) {
  return { minor, currency: "USD" };
}

/** Shares money in over whole payments, then counts every row with the links. */
function shared(
  friend: SampleRow,
  payments: readonly SampleRow[],
  otherLinks: readonly ReimbursementLink[] = [],
) {
  const { links, leftOver } = shareOut(
    friend.amount,
    friend.baseRate,
    payments.map((row) => ({
      id: row.id,
      postedOn: row.postedOn,
      room: roomLeft(row, otherLinks, friend.id),
      rate: row.baseRate,
    })),
  );
  const made = links.map(({ paymentId, amountMinor, countedMinor }) => {
    const paid = payments.find(({ id }) => id === paymentId);
    if (paid === undefined) throw new Error("Expected a payment.");
    return link(friend, paid, amountMinor, countedMinor);
  });
  const counted = countRows([...payments, friend], [...otherLinks, ...made]);

  return {
    parts: links.map(({ amountMinor }) => amountMinor),
    countedOff: links.map(({ countedMinor }) => countedMinor),
    left: leftOver,
    counted: counted.slice(0, -1).map((row) => row.counted.minor),
    combined: sumMinor(counted.map((row) => row.countedBase.minor)),
  };
}

describe("shareOut", () => {
  it("shares one reimbursement over two payments by size", () => {
    const october = payment("october", { postedOn: "2026-10-05", minor: -12000 });
    const november = payment("november", { postedOn: "2026-11-06", minor: -8000 });
    const friend = reimbursement("friend", { postedOn: "2026-11-20", minor: 15000 });

    expect(shared(friend, [october, november])).toEqual({
      parts: [9000, 6000],
      countedOff: [9000, 6000],
      left: usd(0),
      counted: [-3000, -2000],
      combined: -5000,
    });
  });

  it("shares half a trip's cost over its payments", () => {
    const flights = payment("flights", { postedOn: "2026-09-14", minor: -60000 });
    const hotel = payment("hotel", { postedOn: "2026-10-03", minor: -40000 });
    const dinner = payment("dinner", { postedOn: "2026-10-04", minor: -20000 });
    const friend = reimbursement("friend", { postedOn: "2026-11-10", minor: 60000 });

    expect(shared(friend, [flights, hotel, dinner])).toMatchObject({
      parts: [30000, 20000, 10000],
      left: usd(0),
      counted: [-30000, -20000, -10000],
      combined: -60000,
    });
  });

  it("fills a smaller payment and leaves the rest over", () => {
    const dinner = payment("dinner", { postedOn: "2026-10-28", minor: -20000 });
    const friend = reimbursement("friend", { postedOn: "2026-11-03", minor: 25000 });

    expect(shared(friend, [dinner])).toMatchObject({
      parts: [20000],
      left: usd(5000),
      counted: [0],
      combined: 5000,
    });
  });

  it("takes only what a hidden reimbursement doesn't hold", () => {
    const dinner = payment("dinner", { postedOn: "2026-10-28", minor: -20000 });
    const hidden = {
      ...reimbursement("hidden", { postedOn: "2026-11-03", minor: 10000 }),
      hidden: true,
    };
    const second = reimbursement("second", { postedOn: "2026-11-05", minor: 15000 });

    expect(
      shared(second, [dinner], [link(hidden, dinner, 10000)]),
    ).toMatchObject({ parts: [10000], left: usd(5000) });
  });

  it("gives a minor unit that's still to give to the oldest payment on a tie", () => {
    const friend = reimbursement("friend", { postedOn: "2026-10-20", minor: 10000 });
    const [a, b, c] = ["2026-10-07", "2026-10-05", "2026-10-06"].map(
      (postedOn, index) =>
        payment(["a", "b", "c"][index], { postedOn, minor: -10000 }),
    );

    // The links keep the order the payments came in.
    expect(shared(friend, [a, b, c])).toMatchObject({
      parts: [3333, 3334, 3333],
      counted: [-6667, -6666, -6667],
      combined: -20000,
    });
  });

  it("gives it to the first ID when the payments posted on one day", () => {
    const friend = reimbursement("friend", { postedOn: "2026-10-20", minor: 10000 });
    const [c, a, b] = ["c", "a", "b"].map((id) =>
      payment(id, { postedOn: "2026-10-05", minor: -10000 }),
    );

    expect(shared(friend, [c, a, b]).parts).toEqual([3333, 3334, 3333]);
  });

  it("gives it to the largest remainder before the oldest payment", () => {
    // 100 over 100 and 200 is 33.33 and 66.67.
    const small = payment("small", { postedOn: "2026-10-01", minor: -100 });
    const large = payment("large", { postedOn: "2026-10-09", minor: -200 });
    const friend = reimbursement("friend", { postedOn: "2026-10-20", minor: 100 });

    expect(shared(friend, [small, large]).parts).toEqual([33, 67]);
  });

  it("shares by value across two currencies", () => {
    const euros = payment("euros", { postedOn: "2026-10-05", minor: -20000, currency: "EUR", rate: "1.08" });
    const dollars = payment("dollars", { postedOn: "2026-10-06", minor: -21600 });
    const friend = reimbursement("friend", { postedOn: "2026-10-20", minor: 10800 });

    expect(shared(friend, [euros, dollars])).toEqual({
      parts: [5400, 5400],
      countedOff: [5000, 5400],
      left: usd(0),
      counted: [-15000, -16200],
      combined: -32400,
    });
  });

  it("shares euros back at their own rate, over dollars and euros", () => {
    // 250.00 USD at 1.25 needs 200.00 EUR, the same as the euro payment.
    const dollars = payment("dollars", { postedOn: "2026-10-05", minor: -25000 });
    const euros = payment("euros", { postedOn: "2026-10-06", minor: -20000, currency: "EUR", rate: "1.25" });
    const friend = reimbursement("friend", { postedOn: "2026-10-20", minor: 10000, currency: "EUR", rate: "1.25" });

    expect(shared(friend, [dollars, euros])).toEqual({
      parts: [5000, 5000],
      countedOff: [6250, 5000],
      left: { minor: 0, currency: "EUR" },
      counted: [-18750, -15000],
      combined: -37500,
    });
  });

  type Side = [minor: number, currency: "USD" | "EUR", rate: string];

  it.each<[string, Side, Side, number, number, number]>([
    ["dollars for part of a euro payment", [-20000, "EUR", "1.08"], [10000, "USD", "1"], 10000, 9259, 0],
    ["dollars that fill a euro payment", [-20000, "EUR", "1.08"], [21600, "USD", "1"], 21600, 20000, 0],
    ["more dollars than a euro payment", [-20000, "EUR", "1.08"], [25000, "USD", "1"], 21600, 20000, 3400],
    ["euros for part of a dollar payment", [-20000, "USD", "1"], [9000, "EUR", "1.10"], 9000, 9900, 0],
    ["more euros than a dollar payment", [-10000, "USD", "1"], [11000, "EUR", "1.10"], 9091, 10000, 1909],
    ["euros for euros, at another rate", [-20000, "EUR", "1.08"], [5000, "EUR", "1.10"], 5000, 5000, 0],
    ["a payment whose rate is below 1, filled", [-10005, "EUR", "0.90"], [9005, "USD", "1"], 9005, 10005, 0],
  ])("links one payment as the fill rule does: %s", (_name, out, back, part, countedOff, left) => {
    const bill = payment("bill", { postedOn: "2026-10-10", minor: out[0], currency: out[1], rate: out[2] });
    const friend = reimbursement("friend", { postedOn: "2026-10-12", minor: back[0], currency: back[1], rate: back[2] });

    expect(shared(friend, [bill])).toMatchObject({
      parts: [part],
      countedOff: [countedOff],
      left: { minor: left, currency: back[1] },
    });
  });

  it("leaves everything over with no payments", () => {
    expect(shareOut(usd(10000), "1", [])).toEqual({ links: [], leftOver: usd(10000) });
  });

  it("makes no link for a payment with nothing left to pay back", () => {
    const payments = [0, 500].map((room, index) => ({
      id: ["full", "open"][index],
      postedOn: "2026-10-05",
      room: usd(room),
      rate: "1",
    }));

    expect(shareOut(usd(300), "1", payments)).toEqual({
      links: [{ paymentId: "open", amountMinor: 300, countedMinor: 300 }],
      leftOver: usd(0),
    });
  });

  it("makes no link for a part that rounds to 0, and leaves that money over", () => {
    // 2 over 1 and 9999 gives the small payment 0.0002 of a cent.
    const small = { id: "small", postedOn: "2026-10-01", room: usd(1), rate: "1" };
    const large = { id: "large", postedOn: "2026-10-02", room: usd(9999), rate: "1" };
    expect(shareOut(usd(2), "1", [small, large])).toEqual({
      links: [{ paymentId: "large", amountMinor: 2, countedMinor: 2 }],
      leftOver: usd(0),
    });

    // 1 cent at 3 dollars to the euro counts as 0 euro cents.
    const euros = { id: "euros", postedOn: "2026-10-01", room: { minor: 500, currency: "EUR" }, rate: "3" };
    expect(shareOut(usd(1), "1", [euros])).toEqual({ links: [], leftOver: usd(1) });
  });

  it("always gives parts that fit and add up, at any size and rate", () => {
    // Each rate in ten-thousandths, and the USD that fills 7 EUR, 1 USD, 30 EUR
    // and 13 USD at it. At the last rate a part of 1 cent counts as nothing, so
    // more can be left over than the payments' needs leave.
    const rates: [rate: string, scaled: number, needs: number | null][] = [
      ["0.37", 3700, 28],
      ["0.90", 9000, 47],
      ["1.08", 10800, 54],
      ["2.7183", 27183, null],
    ];
    for (let available = 0; available <= 90; available += 1) {
      for (const [rate, scaled, needs] of rates) {
        const payments = [7, 1, 30, 13].map((minor, index) => ({
          id: String(index),
          postedOn: "2026-10-05",
          room: { minor, currency: index % 2 === 0 ? "EUR" : "USD" },
          rate: index % 2 === 0 ? rate : "1",
        }));
        const { links, leftOver } = shareOut(usd(available), "1", payments);

        expect(
          sumMinor([leftOver.minor, ...links.map(({ amountMinor }) => amountMinor)]),
        ).toBe(available);
        expect(leftOver.minor).toBeGreaterThanOrEqual(0);
        if (needs !== null) {
          expect(leftOver.minor).toBe(Math.max(0, available - needs));
        }
        for (const { paymentId, amountMinor, countedMinor } of links) {
          const { room } = payments[Number(paymentId)];
          expect(amountMinor).toBeGreaterThan(0);
          expect(countedMinor).toBeGreaterThan(0);
          expect(countedMinor).toBeLessThanOrEqual(room.minor);
          // The database's rule: both sides are worth the same, to within one
          // minor unit at the larger rate.
          if (room.currency === "EUR") {
            expect(
              Math.abs(amountMinor * 10000 - countedMinor * scaled),
            ).toBeLessThanOrEqual(Math.max(10000, scaled));
          }
        }
      }
    }
  });

  it("shares amounts whose product is past what a number holds exactly", () => {
    // The payments add up to 2^52, and 9/16 of that came back. The shares are
    // 896.6875 at the end of the large one, then 0.5625 and 6.75. The two cents
    // still to give go to 0.75 and 0.6875. In plain numbers the large product
    // loses its last digits, its 0.6875 reads as 0.5, and 0.5625 gets the cent.
    const payments = (
      [["large", 4_503_599_627_370_483], ["one", 1], ["twelve", 12]] as const
    ).map(([id, minor]) => ({
      id,
      postedOn: "2026-10-05",
      room: usd(minor),
      rate: "1",
    }));

    expect(shareOut(usd(2_533_274_790_395_904), "1", payments)).toEqual({
      links: [
        { paymentId: "large", amountMinor: 2_533_274_790_395_897, countedMinor: 2_533_274_790_395_897 },
        { paymentId: "twelve", amountMinor: 7, countedMinor: 7 },
      ],
      leftOver: usd(0),
    });
  });

  it.each([
    ["money out as the reimbursement", usd(-100), []],
    ["the payment's bank amount", usd(100), [{ id: "a", postedOn: "2026-10-05", room: usd(-200), rate: "1" }]],
  ])("refuses %s", (_name, available, payments) => {
    expect(() => shareOut(available, "1", payments)).toThrow(ReimbursementError);
  });
});
