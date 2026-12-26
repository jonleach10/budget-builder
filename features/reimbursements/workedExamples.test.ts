import { describe, expect, it } from "vitest";
import { sumMinor } from "@/lib/money";
import {
  link,
  monthFigures,
  payment,
  reimbursement,
  type SampleRow,
} from "./__fixtures__/linkedRows";
import { countRows, isWaiting, type ReimbursementLink } from "./countedAmounts";
import { linkFor } from "./linkFor";

/** The trip budgets spec's worked examples, 4.3 and 4.4, as months' figures. */

function netSaved(
  rows: readonly SampleRow[],
  links: readonly ReimbursementLink[],
  months: readonly string[],
): number {
  return sumMinor(
    months.map((month) => monthFigures(rows, links, month).netSaved),
  );
}

describe("a $200 payment with $100 back", () => {
  const dinner = payment("dinner", { postedOn: "2026-10-10", minor: -20000 });
  const friend = reimbursement("friend", { postedOn: "2026-10-12", minor: 10000 });

  it("counts $100 in its month and category, with no income", () => {
    expect(
      monthFigures([dinner, friend], [link(friend, dinner, 10000)], "2026-10"),
    ).toEqual({
      spent: { Dining: 10000 },
      income: 0,
      spending: 10000,
      netSaved: -10000,
    });
  });
});

describe("money back in a later month than its payment", () => {
  const dinner = payment("dinner", { postedOn: "2026-10-28", minor: -20000 });
  const friend = reimbursement("friend", { postedOn: "2026-11-03", minor: 10000 });
  const rows = [dinner, friend];

  it.each([
    ["not linked yet", [], 20000, -20000, 10000, 10000],
    ["linked", [link(friend, dinner, 10000)], 10000, -10000, 0, 0],
  ])("%s", (_name, links, dining, october, income, november) => {
    expect(monthFigures(rows, links, "2026-10")).toMatchObject({
      spent: { Dining: dining },
      netSaved: october,
    });
    expect(monthFigures(rows, links, "2026-11")).toMatchObject({
      income,
      netSaved: november,
    });
    expect(netSaved(rows, links, ["2026-10", "2026-11"])).toBe(-10000);
  });
});

describe("several reimbursements for one payment", () => {
  it("takes each one off the payment, in the payment's month", () => {
    const dinner = payment("dinner", { postedOn: "2026-10-10", minor: -30000 });
    const first = reimbursement("first", { postedOn: "2026-10-12", minor: 10000 });
    const second = reimbursement("second", { postedOn: "2026-11-02", minor: 10000 });
    const rows = [dinner, first, second];
    const links = [link(first, dinner, 10000), link(second, dinner, 10000)];

    expect(monthFigures(rows, links, "2026-10")).toMatchObject({
      spent: { Dining: 10000 },
      netSaved: -10000,
    });
    expect(monthFigures(rows, links, "2026-11").netSaved).toBe(0);
  });
});

describe("one reimbursement covering several payments", () => {
  it("takes its part off each payment, in that payment's month", () => {
    const october = payment("october", { postedOn: "2026-10-05", minor: -12000 });
    const november = payment("november", { postedOn: "2026-11-06", minor: -8000 });
    const friend = reimbursement("friend", { postedOn: "2026-11-20", minor: 15000 });
    const rows = [october, november, friend];
    const links = [link(friend, october, 9000), link(friend, november, 6000)];

    expect(monthFigures(rows, links, "2026-10").netSaved).toBe(-3000);
    expect(monthFigures(rows, links, "2026-11")).toMatchObject({
      spending: 2000,
      income: 0,
      netSaved: -2000,
    });
  });

  it("covers three equal payments with parts that differ by 1", () => {
    const payments = ["a", "b", "c"].map((id) =>
      payment(id, { postedOn: "2026-10-05", minor: -10000 }),
    );
    const friend = reimbursement("friend", { postedOn: "2026-10-20", minor: 10000 });
    const links = [3334, 3333, 3333].map((part, index) =>
      link(friend, payments[index], part),
    );

    const counted = countRows([...payments, friend], links).map(
      (row) => row.counted.minor,
    );
    expect(counted).toEqual([-6666, -6667, -6667, 0]);
  });

  it("covers half a trip's payments, each in its own month", () => {
    const flights = payment("flights", { postedOn: "2026-09-14", minor: -60000, category: "Travel" });
    const hotel = payment("hotel", { postedOn: "2026-10-03", minor: -40000, category: "Travel" });
    const dinner = payment("dinner", { postedOn: "2026-10-04", minor: -20000 });
    const friend = reimbursement("friend", { postedOn: "2026-11-10", minor: 60000 });
    const rows = [flights, hotel, dinner, friend];
    const links = [
      link(friend, flights, 30000),
      link(friend, hotel, 20000),
      link(friend, dinner, 10000),
    ];

    expect(monthFigures(rows, links, "2026-09").netSaved).toBe(-30000);
    expect(monthFigures(rows, links, "2026-10")).toMatchObject({
      spent: { Travel: 20000, Dining: 10000 },
      netSaved: -30000,
    });
    expect(monthFigures(rows, links, "2026-11").netSaved).toBe(0);
  });
});

describe("a reimbursement larger than its payment", () => {
  const dinner = payment("dinner", { postedOn: "2026-10-28", minor: -20000 });
  const friend = reimbursement("friend", { postedOn: "2026-11-03", minor: 25000 });
  const rows = [dinner, friend];

  it.each([
    ["not linked yet", [], 20000, -20000, 25000],
    ["linked, with the rest left over as income", [link(friend, dinner, 20000)], 0, 0, 5000],
  ])("%s", (_name, links, dining, october, income) => {
    expect(monthFigures(rows, links, "2026-10")).toMatchObject({
      spent: { Dining: dining },
      netSaved: october,
    });
    expect(monthFigures(rows, links, "2026-11")).toMatchObject({
      income,
      netSaved: income,
    });
    expect(netSaved(rows, links, ["2026-10", "2026-11"])).toBe(5000);
  });
});

describe("a reimbursement in another currency", () => {
  type Side = [minor: number, currency: "USD" | "EUR", rate: string];

  /** Links what the fill rule gives, then reads both rows and Combined. */
  function linked(out: Side, back: Side) {
    const bill = payment("bill", { postedOn: "2026-10-10", minor: out[0], currency: out[1], rate: out[2] });
    const friend = reimbursement("friend", { postedOn: "2026-10-12", minor: back[0], currency: back[1], rate: back[2] });
    const made = linkFor({
      room: { minor: -bill.amount.minor, currency: bill.amount.currency },
      paymentRate: bill.baseRate,
      available: friend.amount,
      reimbursementRate: friend.baseRate,
    });
    if (made === null) throw new Error("Expected a link.");

    const rows = [bill, friend];
    const links = [link(friend, bill, made.amountMinor, made.countedMinor)];
    const [countedBill, countedFriend] = countRows(rows, links);
    return {
      rows,
      links,
      counted: [countedBill.counted.minor, countedBill.countedBase.minor],
      left: [countedFriend.counted.minor, countedFriend.countedBase.minor],
      combined: monthFigures(rows, links, "2026-10").netSaved,
      locked: bill.base.minor + friend.base.minor,
    };
  }

  it.each<[string, Side, Side, number[], number[], number, number]>([
    ["dollars back for part of a euro payment", [-20000, "EUR", "1.08"], [10000, "USD", "1"], [-10741, -11600], [0, 0], -11600, -11600],
    ["dollars that pay a euro payment back in full", [-20000, "EUR", "1.08"], [21600, "USD", "1"], [0, 0], [0, 0], 0, 0],
    ["more dollars than a euro payment", [-20000, "EUR", "1.08"], [25000, "USD", "1"], [0, 0], [3400, 3400], 3400, 3400],
    ["euros back for part of a dollar payment", [-20000, "USD", "1"], [9000, "EUR", "1.10"], [-10100, -10100], [0, 0], -10100, -10100],
    ["more euros than a dollar payment", [-10000, "USD", "1"], [11000, "EUR", "1.10"], [0, 0], [1909, 2100], 2100, 2100],
    // The accepted difference: 100 of the locked dollars is in no figure.
    ["euros back for euros, at another rate", [-20000, "EUR", "1.08"], [5000, "EUR", "1.10"], [-15000, -16200], [0, 0], -16200, -16100],
    ["a payment whose rate is below 1, paid back in full", [-10005, "EUR", "0.90"], [9005, "USD", "1"], [0, 0], [0, 0], 0, 0],
  ])("%s", (_name, out, back, counted, left, combined, locked) => {
    expect(linked(out, back)).toMatchObject({ counted, left, combined, locked });
  });

  it("moves money between the two country views", () => {
    const { rows, links } = linked([-20000, "USD", "1"], [9000, "EUR", "1.10"]);

    expect(monthFigures(rows, [], "2026-10", "us").spending).toBe(20000);
    expect(monthFigures(rows, links, "2026-10", "us").spending).toBe(10100);
    expect(monthFigures(rows, [], "2026-10", "germany").income).toBe(9000);
    expect(monthFigures(rows, links, "2026-10", "germany").income).toBe(0);
  });

  it("counts a dollar dinner the same when euros came back into a German account", () => {
    expect(
      linked([-20000, "USD", "1"], [9259, "EUR", "1.08"]).counted,
    ).toEqual([-10000, -10000]);
  });

  it("can be 1 off the locked dollars inside one currency at one rate, from rounding", () => {
    // -10 and 5 euro cents lock at -11 and 5. The 5 left rounds to 5, not 6.
    expect(
      linked([-10, "EUR", "1.05"], [5, "EUR", "1.05"]),
    ).toMatchObject({ combined: -5, locked: -6 });
  });
});

describe("a linked row that's retyped or hidden", () => {
  const dinner = payment("dinner", { postedOn: "2026-10-28", minor: -20000 });
  const friend = reimbursement("friend", { postedOn: "2026-11-03", minor: 10000 });

  it.each<[string, Partial<SampleRow>, Partial<SampleRow>, number, number, number, number]>([
    ["linked", {}, {}, 10000, 0, 0, -10000],
    ["payment changed to Personal", { type: "personal", category: null }, {}, 0, 20000, 10000, 10000],
    ["payment changed back to Spending", { type: "spending", category: "Dining" }, {}, 10000, 0, 0, -10000],
    ["payment hidden", { hidden: true }, {}, 0, 0, 10000, 10000],
    ["payment shown again", { hidden: false }, {}, 10000, 0, 0, -10000],
    ["reimbursement hidden", {}, { hidden: true }, 20000, 0, 0, -20000],
    ["reimbursement shown again", {}, { hidden: false }, 10000, 0, 0, -10000],
    ["reimbursement changed to Transfer", {}, { type: "transfer" }, 20000, 0, 0, -20000],
  ])("%s", (_name, paymentChange, moneyInChange, dining, personal, income, saved) => {
    const moneyOut = { ...dinner, ...paymentChange };
    const moneyIn = { ...friend, ...moneyInChange };
    const rows = [moneyOut, moneyIn];
    // The same stored link throughout: only the rows change.
    const links = [link(moneyIn, moneyOut, 10000)];

    const october = monthFigures(rows, links, "2026-10");
    expect(october.spent.Dining ?? 0).toBe(dining);
    expect(monthFigures(rows, links, "2026-11").income).toBe(income);
    expect(netSaved(rows, links, ["2026-10", "2026-11"])).toBe(saved);
    expect(
      sumMinor(
        countRows(rows, links)
          .filter(({ type }) => type === "personal")
          .map(({ counted }) => -counted.minor),
      ),
    ).toBe(personal);
  });

  it("moves the counted amount with the payment's category", () => {
    const moved = { ...dinner, category: "Travel" };

    expect(
      monthFigures([moved, friend], [link(friend, moved, 10000)], "2026-10").spent,
    ).toEqual({ Travel: 10000 });
  });

  it("waits again while its payment is hidden", () => {
    const hidden = { ...dinner, hidden: true };

    expect(isWaiting(friend, [link(friend, dinner, 10000)])).toBe(false);
    expect(isWaiting(friend, [link(friend, hidden, 10000)])).toBe(true);
  });
});
