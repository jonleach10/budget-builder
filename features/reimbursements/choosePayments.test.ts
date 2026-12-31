import { describe, expect, it } from "vitest";
import { link, payment, reimbursement } from "./__fixtures__/linkedRows";
import {
  chosenPayments,
  handBack,
  listedPayments,
  withPayment,
  type PaymentChoice,
} from "./choosePayments";
import type { ReimbursementLink } from "./countedAmounts";
import { paymentsToChoose, type NamedPostedRow } from "./paymentsToChoose";

/** Screen 8 of the sketch, state by state, on made-up rows. */

const ACCOUNTS = [
  { id: "card", name: "Card", country: "US" as const },
  { id: "checking", name: "Checking", country: "US" as const },
  { id: "giro", name: "Girokonto", country: "DE" as const },
];

type Row = ReturnType<typeof payment>;

function named(row: Row, extra: Partial<NamedPostedRow> = {}): NamedPostedRow {
  return {
    ...row,
    accountId: row.amount.currency === "EUR" ? "giro" : "card",
    description: `SAMPLE ${row.id.toUpperCase()}`,
    note: null,
    ...extra,
  };
}

const friend = named(reimbursement("friend", { postedOn: "2026-10-12", minor: 10000 }));
const trattoria = named(payment("trattoria", { postedOn: "2026-10-10", minor: -20000 }));
const coffee = named(payment("coffee", { postedOn: "2026-10-06", minor: -1850 }));

function choosing(
  moneyIn: NamedPostedRow,
  candidates: readonly NamedPostedRow[],
  links: readonly ReimbursementLink[] = [],
  accounts = ACCOUNTS,
) {
  return paymentsToChoose({ reimbursement: moneyIn, candidates, links, accounts });
}

const select = (...selected: string[]): PaymentChoice => ({ selected, typed: {} });

function parts(...args: Parameters<typeof chosenPayments>) {
  return chosenPayments(...args).parts.map(({ text, counts, error, edited }) => ({
    text,
    counts,
    error,
    edited,
  }));
}

describe("the payments to choose from", () => {
  it("start with nothing selected, the suggested ones first", () => {
    const old = named(payment("old", { postedOn: "2026-05-01", minor: -3000 }));
    const later = named(payment("later", { postedOn: "2026-10-20", minor: -3000 }));
    const data = choosing(friend, [old, coffee, later, trattoria]);

    expect(data.start).toEqual({ selected: [], typed: {} });
    expect(data.suggested).toBe(2);
    expect(data.payments.map(({ id, old: isOld }) => [id, isOld])).toEqual([
      ["trattoria", false],
      ["coffee", false],
      ["later", false],
      ["old", true],
    ]);
    expect(data.payments[0].shown).toEqual({
      title: "SAMPLE TRATTORIA",
      bankText: null,
      detail: "Oct 10 · Card",
      amount: "-$200.00",
      original: null,
    });
  });

  it("come with the reimbursement in dollars, and a foreign one's own amount", () => {
    const guest = named(
      reimbursement("guest", { postedOn: "2026-10-12", minor: 5000, currency: "EUR", rate: "1.10" }),
    );

    expect(choosing(guest, []).reimbursement).toMatchObject({
      shown: { amount: "$55.00", original: "€50.00" },
      amount: { minor: 5000, currency: "EUR" },
    });
    expect(choosing(friend, []).reimbursement.shown).toEqual({ amount: "$100.00", original: null });
  });

  it.each<[string, Partial<NamedPostedRow>]>([
    ["is hidden", { hidden: true }],
    ["isn't Spending", { type: "personal" }],
    ["is a refund", { amount: { minor: 2000, currency: "USD" }, base: { minor: 2000, currency: "USD" } }],
    ["is on an account that isn't shown", { accountId: "gone" }],
  ])("leave out a row that %s", (_name, change) => {
    expect(choosing(friend, [{ ...trattoria, ...change }]).payments).toEqual([]);
  });

  it("leave out one that another reimbursement has filled, and take off what others hold", () => {
    const other = named(reimbursement("other", { postedOn: "2026-10-11", minor: 5000 }));
    const links = [link(other, coffee, 1850), link(other, trattoria, 3150)];

    const data = choosing(friend, [coffee, trattoria], links);

    expect(data.payments.map(({ id, room }) => [id, room.minor])).toEqual([["trattoria", 16850]]);
  });
});

describe("one payment", () => {
  it("gets the whole reimbursement when it's larger (8.1)", () => {
    const chosen = chosenPayments(choosing(friend, [trattoria]), select("trattoria"));

    expect(chosen.parts).toMatchObject([
      { text: "100.00", counts: "Counts $100.00 of $200.00", edited: false },
    ]);
    expect(chosen).toMatchObject({
      linked: { minor: 10000 },
      leftOver: { minor: 0 },
      over: null,
      links: [{ paymentId: "trattoria", amountMinor: 10000, countedMinor: 10000 }],
    });
  });

  it("is filled by a larger one, with the rest left over (8.4)", () => {
    const more = { ...friend, amount: { minor: 25000, currency: "USD" } };
    const chosen = chosenPayments(choosing(more, [trattoria]), select("trattoria"));

    expect(chosen.parts).toMatchObject([
      { text: "200.00", counts: "Fills it. Counts $0.00 of $200.00" },
    ]);
    expect(chosen.leftOver).toEqual({ minor: 5000, currency: "USD" });
  });

  it("still counts what a hidden reimbursement holds, though that part is taken", () => {
    const other = { ...friend, id: "other", hidden: true };
    const data = choosing(friend, [trattoria], [link(other, trattoria, 10000)]);

    // $100.00 is left to pay back, but all $200.00 counts until this one is linked.
    expect(data.payments[0]).toMatchObject({ room: { minor: 10000 }, counted: { minor: 20000 } });
    expect(parts(data, select("trattoria"))).toMatchObject([
      { text: "100.00", counts: "Fills it. Counts $100.00 of $200.00" },
    ]);
  });

  it("takes off what a reimbursement that isn't hidden covers", () => {
    const other = { ...friend, id: "other" };
    const data = choosing(friend, [trattoria], [link(other, trattoria, 5000)]);

    expect(parts(data, select("trattoria"))).toMatchObject([
      { text: "100.00", counts: "Counts $50.00 of $200.00" },
    ]);
  });

  it("in euros converts at the rate saved with it (8.8)", () => {
    const hotel = named(
      payment("hotel", { postedOn: "2026-10-04", minor: -20000, currency: "EUR", rate: "1.08" }),
    );
    const data = choosing(friend, [hotel]);

    expect(data.payments[0].shown).toMatchObject({
      detail: "Oct 4 · Girokonto · rate 1.08",
      amount: "-$216.00",
      original: "-€200.00",
    });
    expect(parts(data, select("hotel"))).toMatchObject([
      { text: "100.00", counts: "Counts €107.41 of €200.00, $116.00" },
    ]);
  });
});

describe("several payments", () => {
  const movies = named(payment("movies", { postedOn: "2026-10-05", minor: -12000 }));
  const diner = named(payment("diner", { postedOn: "2026-11-06", minor: -8000 }));
  const guest = named(reimbursement("guest", { postedOn: "2026-11-20", minor: 15000 }));
  const data = choosing(guest, [movies, diner]);
  const both = select("movies", "diner");

  it("share it by what's left of each (8.5)", () => {
    const chosen = chosenPayments(data, both);

    expect(chosen.links).toEqual([
      { paymentId: "diner", amountMinor: 6000, countedMinor: 6000 },
      { paymentId: "movies", amountMinor: 9000, countedMinor: 9000 },
    ]);
    expect(chosen.leftOver?.minor).toBe(0);
  });

  it("keep a typed part, and share what it leaves (8.7)", () => {
    expect(parts(data, { ...both, typed: { movies: "70" } })).toEqual([
      { text: "80.00", counts: "Fills it. Counts $0.00 of $80.00", error: null, edited: false },
      { text: "70", counts: "Counts $50.00 of $120.00", error: null, edited: true },
    ]);
  });

  it("give one nothing when typed parts use it all, and don't link it", () => {
    const typed = { ...both, typed: { movies: "120" } };
    const small = { ...guest, amount: { minor: 12000, currency: "USD" } };
    const chosen = chosenPayments(choosing(small, [movies, diner]), typed);

    expect(chosen.parts.find(({ payment: { id } }) => id === "diner")).toMatchObject({
      text: "0.00",
      counts: "Nothing is left to share, so this payment isn't linked.",
      link: null,
    });
    expect(chosen.links).toEqual([
      { paymentId: "movies", amountMinor: 12000, countedMinor: 12000 },
    ]);
  });
});

describe("a typed part", () => {
  const data = choosing(friend, [trattoria, coffee]);
  const typed = (text: string) => ({ ...select("trattoria"), typed: { trattoria: text } });

  it("over the reimbursement says by how much, and can't be saved (8.9)", () => {
    const chosen = chosenPayments(data, typed("150.00"));

    expect(chosen).toMatchObject({
      linked: { minor: 15000 },
      leftOver: null,
      links: null,
      over: "The parts add up to $50.00 more than the reimbursement. Lower a part.",
    });
  });

  it.each([
    ["200.01", "Enter $200.00 or less, which is what's left to pay back."],
    ["", "Enter an amount above 0.00, or clear this payment."],
    ["0", "Enter an amount above 0.00, or clear this payment."],
    ["-5", "Enter an amount of 0.00 or more."],
    ["ten", "Enter an amount such as 450.00."],
  ])("of %j says %j, and can't be saved", (text, error) => {
    const chosen = chosenPayments(data, typed(text));

    expect(chosen.parts).toMatchObject([{ text, error, counts: null }]);
    expect(chosen.links).toBeNull();
  });

  it("is forgotten when its payment is cleared", () => {
    const cleared = withPayment(typed("20"), "trattoria", false);

    expect(cleared).toEqual({ selected: [], typed: {} });
    expect(withPayment(cleared, "trattoria", true)).toEqual(select("trattoria"));
  });
});

describe("stored links", () => {
  it("open as shares when sharing gives the same", () => {
    const data = choosing(friend, [trattoria], [link(friend, trattoria, 10000)]);

    expect(data.start).toEqual(select("trattoria"));
  });

  it("open as typed when the owner had changed them", () => {
    const data = choosing(friend, [trattoria], [link(friend, trattoria, 6000)]);

    expect(data.start).toEqual({ selected: ["trattoria"], typed: { trattoria: "60.00" } });
    expect(chosenPayments(data, data.start).leftOver?.minor).toBe(4000);
  });

  it("leave out a payment that no longer fits, so saving drops its link", () => {
    const links = [link(friend, trattoria, 6000), link(friend, coffee, 1850)];
    const data = choosing(friend, [{ ...trattoria, hidden: true }, coffee], links);

    expect(data.start.selected).toEqual(["coffee"]);
    expect(chosenPayments(data, data.start).links).toMatchObject([{ paymentId: "coffee" }]);
  });

  it("take what's left when another reimbursement has filled part of the payment since", () => {
    const was = { ...friend, type: "income" };
    const other = named(reimbursement("other", { postedOn: "2026-10-13", minor: 15000 }));
    const links = [link(was, trattoria, 10000), link(other, trattoria, 15000)];
    const data = choosing(was, [trattoria], links);

    expect(parts(data, data.start)).toMatchObject([{ text: "50.00", error: null }]);
  });

  it("fill a euro payment again when what's left of it converts to a cent less", () => {
    const hotel = named(
      payment("hotel", { postedOn: "2026-10-04", minor: -20000, currency: "EUR", rate: "1.08" }),
    );
    const first = named(reimbursement("first", { postedOn: "2026-10-12", minor: 7000 }));
    const second = named(reimbursement("second", { postedOn: "2026-10-13", minor: 15000 }));
    // The second fills the hotel, so €64.81 is left for the first: $69.99 at 1.08.
    const links = [link(first, hotel, 7000, 6481), link(second, hotel, 14601, 13519)];
    const data = choosing(first, [hotel], links);

    expect(data.start).toEqual(select("hotel"));
    expect(data.unfit).toBe(0);
    expect(parts(data, data.start)).toMatchObject([
      { text: "69.99", counts: "Fills it. Counts €0.00 of €200.00, $0.00", error: null },
    ]);
    expect(handBack(data, data.start)?.links).toEqual([
      { paymentId: "hotel", amountMinor: 6999, countedMinor: 6481 },
    ]);
  });

  it("stay on a payment whose account isn't shown, with nothing that names it", () => {
    const hotel = named(
      payment("hotel", { postedOn: "2026-10-04", minor: -20000, currency: "EUR", rate: "1.08" }),
    );
    const usOnly = ACCOUNTS.filter(({ country }) => country === "US");
    const data = choosing(friend, [hotel], [link(friend, hotel, 10000, 9259)], usOnly);

    expect(data.payments).toMatchObject([{ id: "hotel", shown: null }]);
    expect(JSON.stringify(data)).not.toMatch(/HOTEL|Girokonto/);
    expect(parts(data, data.start)).toMatchObject([{ text: "100.00", counts: null }]);
    expect(handBack(data, data.start)?.lines).toEqual([
      {
        title: "Pays back a payment that isn't shown",
        detail: null,
        month: null,
        amount: "$100.00",
        original: null,
        part: "Part used",
      },
    ]);
  });
});

describe("the list", () => {
  const many = Array.from({ length: 12 }, (_, index) =>
    named(
      payment(`p${index}`, {
        postedOn: `2026-09-${String(28 - index).padStart(2, "0")}`,
        minor: -1000 - index,
      }),
    ),
  );
  const old = named(payment("old", { postedOn: "2026-02-01", minor: -3000 }), {
    note: "Ski trip",
    description: "SAMPLE LODGE",
  });
  const data = choosing(friend, [...many, old]);
  const ids = (selected: string[], search = "") =>
    listedPayments(data, selected, search).listed.map(({ id }) => id);

  it("shows the first suggested ones, and says how many there are", () => {
    expect(ids([])).toEqual(["p0", "p1", "p2", "p3", "p4", "p5", "p6", "p7"]);
    expect(listedPayments(data, [], "").caption).toBe(
      "Suggested: payments from the 90 days before, best match first. Showing 8 of 12. Search for any other payment.",
    );
  });

  it.each([
    ["a short search", data, "ski", "Payments that match, newest first."],
    ["a long one", data, "sample", "Payments that match, newest first. Showing 8 of 13. Type more to narrow them."],
    ["a search with no match", data, "nothing", "No payments match. One that was paid back in full isn't listed."],
    [
      "nothing suggested",
      choosing(friend, [old]),
      "",
      "No payments fit. Search for any payment, or leave this row as a reimbursement. It counts as income until you choose a payment.",
    ],
  ])("says what it holds after %s", (_name, payments, search, caption) => {
    expect(listedPayments(payments, [], search).caption).toBe(caption);
  });

  it("finds any payment by its label or bank text, old ones too", () => {
    expect(ids([], " ski ")).toEqual(["old"]);
    expect(ids([], "lodge")).toEqual(["old"]);
    expect(ids([], "nothing")).toEqual([]);
  });

  it("always lists a selected one, in its place if it has one", () => {
    expect(ids(["p2"])[2]).toBe("p2");
    expect(ids(["p11"])[0]).toBe("p11");
    expect(ids(["p2"], "lodge")).toEqual(["p2", "old"]);
  });
});

describe("handing back to Edit Row", () => {
  it("lists each payment with its part, oldest first, and what's left over", () => {
    const more = { ...friend, amount: { minor: 25000, currency: "USD" } };
    const data = choosing(more, [trattoria, coffee]);

    expect(handBack(data, select("trattoria", "coffee"))).toEqual({
      choice: select("trattoria", "coffee"),
      links: [
        { paymentId: "trattoria", amountMinor: 20000, countedMinor: 20000 },
        { paymentId: "coffee", amountMinor: 1850, countedMinor: 1850 },
      ],
      lines: [
        {
          title: "SAMPLE COFFEE",
          detail: "Oct 6 · Card",
          month: null,
          amount: "-$18.50",
          original: null,
          part: "Part $18.50",
        },
        {
          title: "SAMPLE TRATTORIA",
          detail: "Oct 10 · Card",
          month: null,
          amount: "-$200.00",
          original: null,
          part: "Part $200.00",
        },
      ],
      leftOver: "$31.50",
    });
  });

  it("gives nothing left over with no payment, because all of it waits", () => {
    expect(handBack(choosing(friend, [trattoria]), select())).toMatchObject({
      links: [],
      lines: [],
      leftOver: null,
    });
  });

  it("gives null while a part has to be corrected", () => {
    const typed = { ...select("trattoria"), typed: { trattoria: "150" } };

    expect(handBack(choosing(friend, [trattoria]), typed)).toBeNull();
  });
});
