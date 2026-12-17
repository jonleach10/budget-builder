import { describe, expect, it } from "vitest";
import { ReimbursementError } from "./errors";
import { linkFor } from "./linkFor";

function usd(minor: number) {
  return { minor, currency: "USD" };
}

function eur(minor: number) {
  return { minor, currency: "EUR" };
}

describe("linkFor", () => {
  it.each([
    // What's left to pay back, its rate, the money in, its rate, then the link.
    ["dollars for part of a euro payment", eur(20000), "1.08", usd(10000), "1", 10000, 9259],
    ["dollars that fill a euro payment exactly", eur(20000), "1.08", usd(21600), "1", 21600, 20000],
    ["more dollars than a euro payment needs", eur(20000), "1.08", usd(25000), "1", 21600, 20000],
    ["euros for part of a dollar payment", usd(20000), "1", eur(9000), "1.10", 9000, 9900],
    ["more euros than a dollar payment needs", usd(10000), "1", eur(11000), "1.10", 9091, 10000],
    ["euros back for euros, at another rate", eur(20000), "1.08", eur(5000), "1.10", 5000, 5000],
    ["a fill whose part is a half, rounded up", eur(10005), "0.90", usd(9005), "1", 9005, 10005],
    ["more dollars than a dollar payment needs",usd(20000), "1", usd(25000), "1", 20000, 20000],
  ])("links %s", (_name, room, paymentRate, available, reimbursementRate, amountMinor, countedMinor) => {
    expect(
      linkFor({ room, paymentRate, available, reimbursementRate }),
    ).toEqual({ amountMinor, countedMinor });
  });

  it.each([
    ["the payment has nothing left to pay back", eur(0), usd(100)],
    ["the reimbursement has nothing left", eur(100), usd(0)],
  ])("makes no link when %s", (_name, room, available) => {
    expect(
      linkFor({ room, paymentRate: "1.08", available, reimbursementRate: "1" }),
    ).toBeNull();
  });

  it("makes no link when the part converts to nothing", () => {
    // 1 cent at 0.40 rounds to 0, so neither side could store it.
    expect(
      linkFor({ room: eur(1), paymentRate: "0.40", available: usd(500), reimbursementRate: "1" }),
    ).toBeNull();
    expect(
      linkFor({ room: eur(500), paymentRate: "3", available: usd(1), reimbursementRate: "1" }),
    ).toBeNull();
  });

  it("never takes more than either side has, at any rate", () => {
    for (const paymentRate of ["0.37", "0.90", "1.08", "1.5", "2.7183"]) {
      for (let room = 1; room <= 60; room += 1) {
        for (let available = 1; available <= 60; available += 1) {
          const made = linkFor({
            room: eur(room),
            paymentRate,
            available: usd(available),
            reimbursementRate: "1",
          });
          if (made === null) continue;
          expect(made.countedMinor).toBeLessThanOrEqual(room);
          expect(made.amountMinor).toBeLessThanOrEqual(available);
        }
      }
    }
  });

  it.each([
    ["the payment's bank amount", eur(-20000), usd(100)],
    ["money out as the reimbursement", eur(20000), usd(-100)],
  ])("refuses %s", (_name, room, available) => {
    expect(() =>
      linkFor({ room, paymentRate: "1.08", available, reimbursementRate: "1" }),
    ).toThrow(ReimbursementError);
  });
});
