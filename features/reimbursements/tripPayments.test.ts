import { describe, expect, it } from "vitest";
import { link, payment, reimbursement } from "./__fixtures__/linkedRows";
import {
  chosenPayments,
  tripSelectedText,
  tripStepText,
  withPayment,
  withTripPayments,
} from "./choosePayments";
import type { ReimbursementLink } from "./countedAmounts";
import { paymentsToChoose, type NamedPostedRow } from "./paymentsToChoose";

/** Money back for a whole trip, linked across its payments in one step. */

const ACCOUNTS = [{ id: "card", name: "Card", country: "US" as const }];
const TRIPS = [
  { id: "ski", name: "Ski Week" },
  { id: "lake", name: "Lake Weekend" },
];

const named = (row: ReturnType<typeof payment>, extra: Partial<NamedPostedRow> = {}): NamedPostedRow => ({
  ...row,
  accountId: "card",
  description: `SAMPLE ${row.id.toUpperCase()}`,
  note: null,
  ...extra,
});

const lake = { tripId: "lake" };
const flights = named(payment("flights", { postedOn: "2026-09-14", minor: -60000 }), lake);
const hotel = named(payment("hotel", { postedOn: "2026-10-03", minor: -40000 }), lake);
const dinner = named(payment("dinner", { postedOn: "2026-10-04", minor: -20000 }), lake);
const coffee = named(payment("coffee", { postedOn: "2026-11-01", minor: -500 }), { tripId: null });
const friend = named(reimbursement("friend", { postedOn: "2026-11-10", minor: 60000 }));

const choosing = (
  candidates: readonly NamedPostedRow[],
  links: readonly ReimbursementLink[] = [],
) => paymentsToChoose({ reimbursement: friend, candidates, links, accounts: ACCOUNTS, trips: TRIPS });

const NOTHING = { selected: [], typed: {} };

describe("a trip's payments", () => {
  it("share half of the trip back by what's left of each, whatever month they're in", () => {
    const data = choosing([flights, hotel, dinner, coffee]);
    const [trip] = data.trips;
    const chosen = chosenPayments(data, withTripPayments(NOTHING, trip));

    expect(data.trips).toMatchObject([{ id: "lake", name: "Lake Weekend", notShown: 0 }]);
    expect(
      Object.fromEntries(chosen.links?.map(({ paymentId, amountMinor }) => [paymentId, amountMinor]) ?? []),
    ).toEqual({ flights: 30000, hotel: 20000, dinner: 10000 });
    expect(chosen.leftOver?.minor).toBe(0);
  });

  it("leave out one that's paid back already, and a trip with none left isn't offered", () => {
    const other = named(reimbursement("other", { postedOn: "2026-11-01", minor: 20000 }));

    expect(choosing([flights, dinner], [link(other, dinner, 20000)]).trips).toMatchObject([
      { paymentIds: ["flights"] },
    ]);
    expect(choosing([dinner], [link(other, dinner, 20000)]).trips).toEqual([]);
  });

  it.each([
    ["hidden", { hidden: true }],
    ["no longer Spending", { type: "personal" }],
  ])("leave out one that's %s", (_name, change) => {
    expect(choosing([{ ...dinner, ...change }]).trips).toEqual([]);
  });

  it("on a hidden account are counted, and not given", () => {
    const [trip] = choosing([flights, { ...hotel, accountId: "giro" }]).trips;

    expect(trip).toMatchObject({ paymentIds: ["flights"], notShown: 1 });
  });

  it("leave out a split charge with a part in the trip, and count it once", () => {
    const split = { ...hotel, type: "split", tripId: null, partTripIds: ["lake", "lake", "ski"] };

    expect(choosing([flights, split]).trips).toEqual([
      { id: "lake", name: "Lake Weekend", paymentIds: ["flights"], notShown: 0, splits: 1 },
    ]);
    expect(choosing([flights, { ...split, hidden: true }]).trips).toMatchObject([{ splits: 0 }]);
  });

  it.each([
    [0, 0, ""],
    [1, 0, " 1 payment on a hidden account isn't selected."],
    [2, 0, " 2 payments on hidden accounts aren't selected."],
    [0, 1, " 1 split charge isn't selected, because it can't be paid back."],
    [1, 2, " 1 payment on a hidden account isn't selected. 2 split charges aren't selected, because they can't be paid back."],
  ])("say what the step leaves out, with %i on hidden accounts and %i split", (notShown, splits, said) => {
    expect(tripStepText({ notShown, splits })).toBe(
      `Every payment in the trip with something left to pay back is selected, and the reimbursement is shared across them.${said}`,
    );
  });

  it("are counted once they're selected, and a payment in no trip isn't among them", () => {
    const [three] = choosing([flights, hotel, dinner, coffee]).trips;
    const [one] = choosing([flights, coffee]).trips;

    expect(tripSelectedText(three)).toBe("3 payments in Lake Weekend are selected.");
    expect(tripSelectedText(one)).toBe("1 payment in Lake Weekend is selected.");
  });

  it("come beside what was selected before, with its typed part, and once each", () => {
    const before = { ...withPayment(NOTHING, "coffee", true), typed: { coffee: "2.00" } };
    const choice = withTripPayments(before, { paymentIds: ["flights", "coffee"] });

    expect(choice).toEqual({ selected: ["coffee", "flights"], typed: { coffee: "2.00" } });
  });
});
