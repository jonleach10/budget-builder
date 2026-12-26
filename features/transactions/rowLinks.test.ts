import { describe, expect, it, vi } from "vitest";
import {
  linkedTables,
  storedLink,
  storedRow,
  type StoredRow,
} from "@/features/budget/__fixtures__/linkedTables";
import type { Countries } from "@/features/settings/countries";
import { recordingClient } from "@/lib/__fixtures__/recordingClient";
import { loadTransactionsScreen } from "./loadTransactions";

/** What each row on Transactions says about its reimbursements, from the stored rows and links. */

const session = vi.hoisted(() => ({ client: null as unknown }));

vi.mock("@/features/auth/requireSession", () => ({
  serverClient: async () => session.client,
}));

const [OCTOBER, NOVEMBER] = ["2026-10", "2026-11"];

const dinner = storedRow("dinner", {
  postedOn: "2026-10-28",
  minor: -20000,
  type: "spending",
  category: "dining",
});
const friend = storedRow("friend", {
  postedOn: "2026-11-03",
  minor: 10000,
  type: "reimbursement",
  account: "acct-savings",
});
/** €200.00 at 1.08, which the list shows as $216.00. */
const hotel = storedRow("hotel", {
  postedOn: "2026-10-10",
  minor: -20000,
  type: "spending",
  category: "travel",
  account: "acct-giro",
  rate: "1.08",
});
/** €110.00 at 1.10, which the list shows as $121.00. */
const euros = storedRow("euros", {
  postedOn: "2026-10-30",
  minor: 11000,
  type: "reimbursement",
  account: "acct-giro",
  rate: "1.10",
});

type Links = ReturnType<typeof storedLink>[];

async function load(
  month: string,
  rows: readonly StoredRow[],
  links: Links,
  countries: Countries = "us-and-germany",
) {
  const recording = recordingClient(linkedTables(rows, links));
  session.client = recording.client;
  const screen = await loadTransactionsScreen(month, countries);
  if (screen === null) throw new Error("Expected a screen.");
  return { recording, lines: screen.lines };
}

async function linksOf(
  { id, posted_on }: StoredRow,
  rows: readonly StoredRow[],
  links: Links,
  countries?: Countries,
) {
  const { lines } = await load(posted_on.slice(0, 7), rows, links, countries);
  return lines.find((line) => line.id === id)?.links;
}

describe("a pair in different months", () => {
  const rows = [dinner, friend];
  const links = [storedLink(friend, dinner, 10000)];

  it("names the money back on the payment, with what counts", async () => {
    expect(await linksOf(dinner, rows, links)).toEqual({
      kind: "payment",
      counted: "$100.00",
      paidBack: [
        {
          title: "SAMPLE FRIEND",
          detail: "Nov 3 · Sandbox Savings",
          amount: "$100.00",
          original: null,
          part: "Part used",
          month: { href: "/transactions?month=2026-11", text: "Show in November 2026" },
        },
      ],
    });
  });

  it("names the payment on the money back, with the part it uses", async () => {
    expect(await linksOf(friend, rows, links)).toEqual({
      kind: "reimbursement",
      paysBack: [
        {
          title: "SAMPLE DINNER",
          detail: "Oct 28 · Sandbox Checking",
          amount: "-$200.00",
          original: null,
          part: "Part $100.00",
          month: { href: "/transactions?month=2026-10", text: "Show in October 2026" },
        },
      ],
      leftOver: null,
      notes: [],
    });
  });

  it("keeps the bank's amount on both rows", async () => {
    const amounts = [OCTOBER, NOVEMBER].map(
      async (month) => (await load(month, rows, links)).lines[0].amount,
    );

    expect(await Promise.all(amounts)).toEqual(["-$200.00", "$100.00"]);
  });
});

it("links to no other month when both rows are in one, and calls a row by its label", async () => {
  const sameMonth = { ...friend, posted_on: "2026-10-30", note: "Sam" };

  expect(
    await linksOf(dinner, [dinner, sameMonth], [storedLink(sameMonth, dinner, 10000)]),
  ).toMatchObject({ paidBack: [{ title: "Sam", detail: "Oct 30 · Sandbox Savings", month: null }] });
});

it("gives a row from another year its year", async () => {
  const later = { ...friend, posted_on: "2027-01-04" };

  expect(
    await linksOf(dinner, [dinner, later], [storedLink(later, dinner, 10000)]),
  ).toMatchObject({ paidBack: [{ detail: "Jan 4, 2027 · Sandbox Savings" }] });
});

it("lists several, oldest first, and a payment paid back in full counts $0.00", async () => {
  const second = { ...friend, id: "second", posted_on: "2026-10-29", description: "SAMPLE SECOND" };
  const links = [storedLink(friend, dinner, 10000), storedLink(second, dinner, 10000)];

  expect(await linksOf(dinner, [dinner, friend, second], links)).toMatchObject({
    counted: "$0.00",
    paidBack: [{ title: "SAMPLE SECOND" }, { title: "SAMPLE FRIEND" }],
  });
});

describe("a reimbursement's notes", () => {
  it("say it waits, with no payment", async () => {
    expect(await linksOf(friend, [friend], [])).toEqual({
      kind: "reimbursement",
      paysBack: [],
      leftOver: null,
      notes: ["Waiting for a payment"],
    });
  });

  it("say it waits again while its payment is hidden", async () => {
    const hidden = { ...dinner, hidden: true };

    expect(
      await linksOf(friend, [hidden, friend], [storedLink(friend, hidden, 10000)]),
    ).toMatchObject({ paysBack: [], notes: ["Waiting for a payment"] });
  });

  it("say what no payment uses", async () => {
    const text = "$40.00 left over, counted as income";

    expect(
      await linksOf(friend, [dinner, friend], [storedLink(friend, dinner, 6000)]),
    ).toMatchObject({ leftOver: text, notes: [text] });
  });
});

describe("nothing", () => {
  it.each<[string, Partial<StoredRow>, Partial<StoredRow>]>([
    ["with no link", {}, { id: "someone-else" }],
    ["while it's hidden", { hidden: true }, {}],
    ["once it isn't Spending", { type: "personal", category_id: null }, {}],
    ["while the money back is hidden", {}, { hidden: true }],
    ["once the money back has another type", {}, { type: "income" }],
  ])("is said on a payment %s", async (_name, paymentChange, moneyInChange) => {
    const payment = { ...dinner, ...paymentChange };
    const moneyIn = { ...friend, ...moneyInChange };
    const links = moneyIn.id === friend.id ? [storedLink(moneyIn, payment, 10000)] : [];

    expect(await linksOf(payment, [payment, moneyIn], links)).toBeNull();
  });
});

describe("payments a row is still linked to", () => {
  async function kept(
    moneyInChange: Partial<StoredRow>,
    paymentChange: Partial<StoredRow> = {},
    others: Links = [],
  ) {
    const payment = { ...dinner, ...paymentChange };
    const moneyIn = { ...friend, ...moneyInChange };
    const links = [storedLink(moneyIn, payment, 6000), ...others];
    const { lines } = await load(NOVEMBER, [payment, moneyIn], links);
    const line = lines.find(({ id }) => id === "friend");
    return { ...line?.keptPayments, unfit: line?.unfitPayments };
  }

  it.each<[string, Partial<StoredRow>]>([
    ["another type", { type: "income" }],
    ["no type", { type: null }],
    ["been hidden", { hidden: true }],
  ])("come with money in that has %s, with their parts", async (_name, change) => {
    expect(await kept(change)).toMatchObject({
      choice: { selected: ["dinner"], typed: { dinner: "60.00" } },
      links: [{ paymentId: "dinner", amountMinor: 6000, countedMinor: 6000 }],
      lines: [{ title: "SAMPLE DINNER", part: "Part $60.00" }],
      leftOver: "$40.00 left over, counted as income",
      unfit: undefined,
    });
  });

  it("don't come while the link counts", async () => {
    expect(await kept({})).toEqual({ unfit: undefined });
  });

  it("are counted instead once they no longer fit, so Edit Row can say their link goes", async () => {
    const full = { ...friend, id: "full", amount_minor: 20000, base_amount_minor: 20000 };

    expect(await kept({ type: "income" }, { hidden: true })).toEqual({ unfit: 1 });
    expect(await kept({ type: "income" }, { type: "personal" })).toEqual({ unfit: 1 });
    expect(await kept({ type: "income" }, {}, [storedLink(full, dinner, 20000)])).toEqual({ unfit: 1 });
  });

  it("say both when one of two still fits", async () => {
    const lunch = storedRow("lunch", { postedOn: "2026-10-29", minor: -3000, type: "personal" });
    const income = { ...friend, type: "income" };

    expect(await kept({ type: "income" }, {}, [storedLink(income, lunch, 3000)])).toMatchObject({
      links: [{ paymentId: "dinner" }],
      unfit: 1,
    });
  });
});

describe("two currencies", () => {
  it("shows what came off a euro payment in dollars, as its amount is, with the euros", async () => {
    const links = [storedLink(friend, hotel, 10000, 9259)];

    expect(await linksOf(hotel, [hotel, friend], links)).toMatchObject({
      counted: "$116.00",
      paidBack: [{ amount: "$100.00", original: "€92.59", part: "Part used" }],
    });
    expect(await linksOf(friend, [hotel, friend], links)).toMatchObject({
      paysBack: [{ amount: "-$216.00", original: "-€200.00", part: "Part $100.00" }],
    });
  });

  it("shows a euro reimbursement's part in dollars, with the euros, on both rows", async () => {
    const bill = { ...dinner, amount_minor: -10000, base_amount_minor: -10000 };
    const links = [storedLink(euros, bill, 9091, 10000)];

    expect(await linksOf(euros, [bill, euros], links)).toMatchObject({
      paysBack: [{ amount: "-$100.00", original: null, part: "Part $100.00 (€90.91)" }],
      leftOver: "$21.00 left over, counted as income",
    });
    expect(await linksOf(bill, [bill, euros], links)).toMatchObject({
      paidBack: [{ amount: "$100.00", original: "€90.91", part: "Part used" }],
    });
  });

  it("holds the same euros on both rows when their rates make the dollars differ", async () => {
    // €50.00 is $55.00 on its own row at 1.10, and takes $54.00 off the hotel at 1.08.
    const guest = { ...euros, amount_minor: 5000, base_amount_minor: 5500 };
    const links = [storedLink(guest, hotel, 5000)];

    expect(await linksOf(hotel, [hotel, guest], links)).toMatchObject({
      counted: "$162.00",
      paidBack: [{ amount: "$54.00", original: "€50.00", part: "Part used" }],
    });
    expect(await linksOf(guest, [hotel, guest], links)).toMatchObject({
      paysBack: [
        { amount: "-$216.00", original: "-€200.00", part: "Part $55.00 (€50.00)" },
      ],
    });
  });
});

describe("US Only, with the other row on a German account", () => {
  it("shows only the date and the part of the money back", async () => {
    const links = [storedLink(euros, dinner, 9091, 10000)];

    expect(await linksOf(dinner, [dinner, euros], links, "us-only")).toEqual({
      kind: "payment",
      counted: "$100.00",
      paidBack: [
        {
          title: "Oct 30",
          detail: null,
          amount: "$100.00",
          original: null,
          part: "Part used",
          month: null,
        },
      ],
    });
  });

  it("sends an unnamed ID for a payment it's still linked to, which a save needs", async () => {
    const income = { ...friend, type: "income" };
    const { lines } = await load(
      NOVEMBER,
      [income, hotel],
      [storedLink(income, hotel, 10000, 9259)],
      "us-only",
    );

    expect(lines[0].keptPayments?.links).toMatchObject([{ paymentId: "hotel" }]);
    expect(JSON.stringify(lines)).not.toMatch(/SAMPLE HOTEL|giro|€|2026-10/i);
  });

  it("sends no ID, name or account of a hidden row while its link counts", async () => {
    const rows = [dinner, friend, hotel, euros];
    const links = [storedLink(euros, dinner, 9091, 10000), storedLink(friend, hotel, 10000, 9259)];

    for (const month of [OCTOBER, NOVEMBER]) {
      const { lines } = await load(month, rows, links, "us-only");
      expect(lines).toHaveLength(1);
      expect(JSON.stringify(lines)).not.toMatch(/euros|hotel|giro|€/i);
    }
  });

  it("says the payment isn't shown, and names neither it nor its account", async () => {
    const links = [storedLink(friend, hotel, 10000, 9259)];
    const shown = await linksOf(friend, [hotel, friend], links, "us-only");

    expect(shown).toMatchObject({
      paysBack: [
        { title: "Pays back a payment that isn't shown", detail: null, amount: "$100.00", month: null },
      ],
      notes: ["Pays back a payment that isn't shown"],
    });
    expect(JSON.stringify(shown)).not.toMatch(/HOTEL|Girokonto|€|2026-10/);
  });
});

it("reads the links once, in the same round trip as the rows", async () => {
  const { recording } = await load(OCTOBER, [dinner, friend], [storedLink(friend, dinner, 10000)]);

  const reads = recording.requests.filter(({ table }) => table === "reimbursement_links");
  expect(reads.map(({ wave, rows }) => [wave, rows])).toEqual([[1, 1]]);
  expect(recording.serialRoundTrips()).toBe(1);
});
