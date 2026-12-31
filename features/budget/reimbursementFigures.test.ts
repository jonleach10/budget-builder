import { describe, expect, it, vi } from "vitest";
import type { Countries } from "@/features/settings/countries";
import { recordingClient } from "@/lib/__fixtures__/recordingClient";
import {
  linkedTables,
  storedLink,
  storedRow,
  type StoredRow,
} from "./__fixtures__/linkedTables";
import { loadBudgetViews, loadOverviewViews } from "./loadScreens";
import type { BudgetView } from "./screenParams";

/** The trip budgets spec's worked examples, 4.3 and 4.4, as Overview and Budget show them. */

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
/** Half of the dinner back, a month later and on another account. */
const friend = storedRow("friend", {
  postedOn: "2026-11-03",
  minor: 10000,
  type: "reimbursement",
  account: "acct-savings",
});

type Links = ReturnType<typeof storedLink>[];
type Shown = { view?: BudgetView; countries?: Countries };

function readFrom(rows: readonly StoredRow[], links: Links) {
  const recording = recordingClient(linkedTables(rows, links));
  session.client = recording.client;
  return recording;
}

/** A month on Overview, and the same month in its trend. */
async function overview(
  month: string,
  rows: readonly StoredRow[],
  links: Links,
  { view = "us", countries = "us-and-germany" }: Shown = {},
) {
  readFrom(rows, links);
  const screen = (await loadOverviewViews(month, NOVEMBER, countries)).screens[view];
  if (screen?.status !== "ready") throw new Error("Expected a ready screen.");

  const { spent, income, netSaved, trend } = screen;
  const { readouts } = trend.columns[month === NOVEMBER ? 11 : 10];
  return { spent, income, netSaved, trend: readouts.map(({ value }) => value) };
}

/** Dining on October's Budget: its figure, and the rows under it. */
async function dining(rows: readonly StoredRow[], links: Links, view: BudgetView = "us") {
  readFrom(rows, links);
  const screen = (await loadBudgetViews(OCTOBER, "us-and-germany")).screens[view];
  if (screen?.status !== "ready") throw new Error("Expected a ready screen.");

  const line = screen.lines.find(({ name }) => name === "Dining");
  return {
    spent: line?.spent,
    rows: line?.transactions.map(({ amount, original }) => [amount, original]),
  };
}

describe("money back in a later month, on another account", () => {
  it("is income in its own month until it's linked", async () => {
    expect(await overview(OCTOBER, [dinner, friend], [])).toEqual({
      spent: "$200.00",
      income: "$0.00",
      netSaved: "-$200.00",
      trend: ["$0.00", "$200.00"],
    });
    expect(await overview(NOVEMBER, [dinner, friend], [])).toEqual({
      spent: "$0.00",
      income: "$100.00",
      netSaved: "$100.00",
      trend: ["$100.00", "$0.00"],
    });
  });

  it("comes off the payment, in the payment's month, once it's linked", async () => {
    const links = [storedLink(friend, dinner, 10000)];

    expect(await overview(OCTOBER, [dinner, friend], links)).toEqual({
      spent: "$100.00",
      income: "$0.00",
      netSaved: "-$100.00",
      trend: ["$0.00", "$100.00"],
    });
    expect(await overview(NOVEMBER, [dinner, friend], links)).toEqual({
      spent: "$0.00",
      income: "$0.00",
      netSaved: "$0.00",
      trend: ["$0.00", "$0.00"],
    });
  });

  it("lowers the category on Budget, and the row still shows the bank's amount", async () => {
    expect(await dining([dinner, friend], [storedLink(friend, dinner, 10000)])).toEqual({
      spent: "$100.00",
      rows: [["-$200.00", null]],
    });
  });
});

it("counts what's left over of a larger reimbursement as income", async () => {
  const more = { ...friend, amount_minor: 25000, base_amount_minor: 25000 };
  const links = [storedLink(more, dinner, 20000)];

  expect(await overview(OCTOBER, [dinner, more], links)).toMatchObject({
    spent: "$0.00",
    netSaved: "$0.00",
  });
  expect(await overview(NOVEMBER, [dinner, more], links)).toMatchObject({
    income: "$50.00",
    netSaved: "$50.00",
    trend: ["$50.00", "$0.00"],
  });
});

it("takes several reimbursements off one payment, and one off several", async () => {
  const lunch = storedRow("lunch", {
    postedOn: "2026-10-05",
    minor: -8000,
    type: "spending",
    category: "dining",
  });
  const second = { ...friend, id: "second", posted_on: "2026-10-30" };
  const links = [
    storedLink(friend, dinner, 6000),
    storedLink(friend, lunch, 4000),
    storedLink(second, dinner, 10000),
  ];

  // 20000 less 16000, and 8000 less 4000.
  expect(await overview(OCTOBER, [dinner, lunch, friend, second], links)).toMatchObject({
    spent: "$80.00",
    income: "$0.00",
  });
});

describe("a linked row that no longer fits", () => {
  it.each<[string, Partial<StoredRow>, Partial<StoredRow>, string, string]>([
    ["a hidden payment", { hidden: true }, {}, "$0.00", "$100.00"],
    ["a payment changed to Personal", { type: "personal", category_id: null }, {}, "$0.00", "$100.00"],
    ["a hidden reimbursement", {}, { hidden: true }, "$200.00", "$0.00"],
    ["a reimbursement changed to Income", {}, { type: "income" }, "$200.00", "$100.00"],
  ])("ignores the link of %s", async (_name, paymentChange, moneyInChange, spent, income) => {
    const moneyOut = { ...dinner, ...paymentChange };
    const moneyIn = { ...friend, ...moneyInChange };
    const links = [storedLink(moneyIn, moneyOut, 10000)];

    expect((await overview(OCTOBER, [moneyOut, moneyIn], links)).spent).toBe(spent);
    expect((await overview(NOVEMBER, [moneyOut, moneyIn], links)).income).toBe(income);
  });
});

describe("two currencies", () => {
  const hotel = storedRow("hotel", {
    postedOn: "2026-10-10",
    minor: -20000,
    type: "spending",
    category: "dining",
    account: "acct-giro",
    rate: "1.08",
  });
  const dollarsBack = { ...friend, posted_on: "2026-10-12" };
  const eurosBack = storedRow("euros", {
    postedOn: "2026-10-12",
    minor: 11000,
    type: "reimbursement",
    account: "acct-giro",
    rate: "1.10",
  });

  it("takes dollars off a euro payment, at the payment's own rate in Combined", async () => {
    const rows = [hotel, dollarsBack];
    const links = [storedLink(dollarsBack, hotel, 10000, 9259)];

    expect((await overview(OCTOBER, rows, links, { view: "germany" })).spent).toBe("€107.41");
    expect((await overview(OCTOBER, rows, links, { view: "us" })).income).toBe("$0.00");
    expect(await overview(OCTOBER, rows, links, { view: "combined" })).toEqual({
      spent: "$116.00",
      income: "$0.00",
      netSaved: "-$116.00",
      trend: ["$0.00", "$116.00"],
    });
  });

  it("keeps the bank's euros and saved dollars on the row in Combined", async () => {
    const links = [storedLink(dollarsBack, hotel, 10000, 9259)];

    expect(await dining([hotel, dollarsBack], links, "combined")).toEqual({
      spent: "$116.00",
      rows: [["-$216.00", "-€200.00"]],
    });
  });

  it("leaves euros over as Germany's income, at their own rate in Combined", async () => {
    const bill = { ...dinner, amount_minor: -10000, base_amount_minor: -10000 };
    const rows = [bill, eurosBack];
    const links = [storedLink(eurosBack, bill, 9091, 10000)];

    expect((await overview(OCTOBER, rows, links, { view: "germany" })).income).toBe("€19.09");
    expect(await overview(OCTOBER, rows, links, { view: "combined" })).toMatchObject({
      spent: "$0.00",
      income: "$21.00",
      netSaved: "$21.00",
    });
  });

  it("still counts a link to an account US Only hides", async () => {
    const links = [storedLink(eurosBack, dinner, 9091, 10000)];

    expect(
      await overview(OCTOBER, [dinner, eurosBack], links, { countries: "us-only" }),
    ).toMatchObject({ spent: "$100.00", income: "$0.00" });
  });
});

describe("what Budget says under a row that was paid back", () => {
  async function paidBack(
    rows: readonly StoredRow[],
    links: Links,
    { view = "us", countries = "us-and-germany" }: Shown = {},
  ) {
    readFrom(rows, links);
    const screen = (await loadBudgetViews(OCTOBER, countries)).screens[view];
    if (screen?.status !== "ready") throw new Error("Expected a ready screen.");
    return screen.lines.flatMap(({ transactions }) => transactions.map((row) => row.paidBack));
  }

  it("is what counts, and when each part came back, oldest first", async () => {
    const second = { ...friend, id: "second", posted_on: "2026-10-30" };
    const links = [storedLink(friend, dinner, 6000), storedLink(second, dinner, 5000)];

    expect(await paidBack([dinner, friend, second], links)).toEqual([
      {
        counted: "$90.00",
        notes: ["Paid back $50.00 on Oct 30", "Paid back $60.00 on Nov 3"],
      },
    ]);
  });

  it("is nothing on a row with no link that counts", async () => {
    const income = { ...friend, type: "income" };

    expect(await paidBack([dinner, friend], [])).toEqual([null]);
    expect(await paidBack([dinner, income], [storedLink(income, dinner, 10000)])).toEqual([null]);
  });

  it("is in the view's currency, so it takes the row's amount to what counts", async () => {
    const hotel = storedRow("hotel", {
      postedOn: "2026-10-10",
      minor: -20000,
      type: "spending",
      category: "dining",
      account: "acct-giro",
      rate: "1.08",
    });
    const links = [storedLink(friend, hotel, 10000, 9259)];

    // 200.00 less 92.59 in euros, and 216.00 less 100.00 in dollars.
    expect(await paidBack([hotel, friend], links, { view: "germany" })).toEqual([
      { counted: "€107.41", notes: ["Paid back €92.59 on Nov 3"] },
    ]);
    expect(await paidBack([hotel, friend], links, { view: "combined" })).toEqual([
      { counted: "$116.00", notes: ["Paid back $100.00 on Nov 3"] },
    ]);
  });

  it("names no account, so US Only says the same about money back on a German one", async () => {
    const euros = { ...friend, account_id: "acct-giro" };
    const links = [storedLink(euros, dinner, 10000)];

    const usOnly = await paidBack([dinner, euros], links, { countries: "us-only" });
    expect(usOnly).toEqual([{ counted: "$100.00", notes: ["Paid back $100.00 on Nov 3"] }]);
  });
});

describe("Overview's Income hint", () => {
  async function hint(rows: readonly StoredRow[], links: Links, month = NOVEMBER) {
    readFrom(rows, links);
    const screen = (await loadOverviewViews(month, NOVEMBER)).screens.us;
    if (screen?.status !== "ready") throw new Error("Expected a ready screen.");
    return screen.incomeHint;
  }

  it("says how much of it is left over from reimbursements", async () => {
    const waiting = { ...friend, id: "waiting", amount_minor: 4500, base_amount_minor: 4500 };

    expect(
      await hint([dinner, friend, waiting], [storedLink(friend, dinner, 8000)]),
    ).toBe("Includes $65.00 left over from reimbursements");
  });

  it("isn't there when nothing is left over, or in another month", async () => {
    expect(await hint([dinner, friend], [storedLink(friend, dinner, 10000)])).toBeNull();
    expect(await hint([dinner, friend], [], OCTOBER)).toBeNull();
  });
});

describe("the links read", () => {
  const links = [storedLink(friend, dinner, 10000)];

  it.each([
    ["Overview", () => loadOverviewViews(OCTOBER, NOVEMBER, "us-and-germany")],
    ["Overview, for a month outside the trend", () => loadOverviewViews("2024-01", NOVEMBER, "us-and-germany")],
    ["Budget", () => loadBudgetViews(OCTOBER, "us-and-germany")],
  ])("is one request, in the same round trip as %s's rows", async (_name, load) => {
    const recording = readFrom([dinner, friend], links);

    await load();

    const reads = recording.requests.filter(({ table }) => table === "reimbursement_links");
    expect(reads.map(({ wave, rows }) => [wave, rows])).toEqual([[1, 1]]);
    // No screen here shows the other row's text or account, so none reads it.
    expect(reads[0].columns).not.toMatch(/description|note|account_id/);
    expect(recording.serialRoundTrips()).toBe(1);
  });
});
