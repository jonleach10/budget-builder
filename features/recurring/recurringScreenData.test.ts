import { describe, expect, it } from "vitest";
import { ACCOUNTS, CATEGORIES } from "@/features/budget/__fixtures__/screenTables";
import { BudgetError } from "@/features/budget/errors";
import { VIEWS, type BudgetView } from "@/features/budget/screenParams";
import { MoneyError } from "@/lib/money";
import { charges, ROWS, STREAM, TODAY } from "./__fixtures__/recurringTables";
import type { RecurringRow } from "./detectRecurring";
import { buildRecurringScreens, type RecurringLine } from "./recurringScreenData";

function screenOf(view: BudgetView, rows: readonly RecurringRow[] = ROWS, today = TODAY) {
  const built = buildRecurringScreens(
    { rows, accounts: ACCOUNTS, categories: CATEGORIES, today },
    VIEWS,
  );
  return built.find((one) => one.view === view)?.screen;
}

function ready(view: BudgetView, rows?: readonly RecurringRow[], today?: string) {
  const screen = screenOf(view, rows, today);
  if (screen?.status !== "ready") throw new Error("Expected charges.");
  return screen;
}

const names = (view: BudgetView) =>
  ready(view).groups.map(({ title, lines }) => [title, lines.map((line) => line.title)]);

function lineOf(title: string, view: BudgetView = "us", rows?: readonly RecurringRow[]): RecurringLine {
  const found = ready(view, rows).groups.flatMap(({ lines }) => lines).find((line) => line.title === title);
  if (found === undefined) throw new Error(`Expected ${title}.`);
  return found;
}

describe("the summary", () => {
  it("adds up the US charges in USD, and says what the total is and leaves out", () => {
    expect(ready("us").summary).toEqual({
      charges: "6 recurring charges",
      isEstimate: true,
      total: "$24,669.39",
      notes: [
        "1 amount varies, so the total is an estimate.",
        "1 charge has no type yet, so it isn't counted.",
        "1 stopped charge isn't counted.",
      ],
      stats: [
        { label: "Monthly", value: "5" },
        { label: "Yearly", value: "1" },
        { label: "Needs a Look", value: "2" },
      ],
    });
  });

  it("adds up Germany's in EUR, with no guess when no amount varies", () => {
    expect(ready("germany").summary).toMatchObject({
      charges: "2 recurring charges",
      isEstimate: false,
      total: "€14,075.88",
      notes: [],
    });
  });

  it("adds up both in USD, the euro ones at the rate saved with each charge", () => {
    const { charges: count, total, notes } = ready("combined").summary;

    // $24,669.39, then 1,247.75 and 24.94 a month.
    expect([count, total]).toEqual(["8 recurring charges", "$39,941.67"]);
    expect(notes).toContain("Euro charges are added in USD at the rate saved with each charge.");
  });

  it("counts a Spending charge with no category, and leaves out one with no type", () => {
    const rows = [
      ...charges("SAMPLE ONE", "acct-card", [["2025-12-10", 1000], ["2026-12-10", 1000]], { category_id: null }),
      ...charges("SAMPLE TWO", "acct-card", [["2025-12-11", 5000], ["2026-12-11", 5000]], { type: null, category_id: null }),
      ...charges("SAMPLE THREE", "acct-card", [["2025-12-12", 5000], ["2026-12-12", 5000]], { type: null, category_id: null }),
    ];

    expect(ready("us", rows).summary).toMatchObject({
      charges: "1 recurring charge",
      total: "$10.00",
      notes: ["2 charges have no type yet, so they aren't counted."],
    });
    expect(lineOf("SAMPLE ONE", "us", rows)).toMatchObject({ category: null, yearly: { notes: [] } });
    expect(lineOf("SAMPLE TWO", "us", rows)).toMatchObject({
      category: null,
      yearly: { amount: "$50.00", notes: ["Not in the total"] },
    });
  });

  it("leaves out charges on an account with no newer rows, and says so once of each", () => {
    const july = [["2026-07-09", 1000], ["2026-08-09", 1000], ["2026-09-09", 1000]] as const;
    const rows = [
      ...STREAM,
      ...charges("SAMPLE DIGEST", "acct-checking", july),
      ...charges("SAMPLE STORAGE", "acct-checking", july, { type: null, category_id: null }),
    ];

    expect(ready("us", rows).summary).toMatchObject({
      charges: "1 recurring charge",
      total: "$167.88",
      notes: ["2 charges are past their dates, and their accounts' rows don't go far enough to tell, so they aren't counted."],
    });
    expect(lineOf("SAMPLE DIGEST", "us", rows)).toMatchObject({
      next: { text: "Not imported yet", note: "Due Oct 9" },
      yearly: { amount: "$120.00", notes: ["Not in the total"] },
      flags: [],
    });
  });

  it("stops at a total too large to hold", () => {
    const huge = Number.MAX_SAFE_INTEGER;
    const rows = ["SAMPLE ONE", "SAMPLE TWO"].flatMap((name) =>
      charges(name, "acct-card", [["2025-12-10", huge], ["2026-12-10", huge]]),
    );

    expect(() => screenOf("us", rows)).toThrow(MoneyError);
  });
});

describe("the list", () => {
  it("has flagged charges first, then the rest by yearly cost, and the stopped last", () => {
    expect(names("us")).toEqual([
      ["Needs a Look", ["SAMPLE GYM CLUB", "Streaming"]],
      [
        "Recurring",
        ["Rent", "SAMPLE POWER CO", "SAMPLE AUTO COVER", "SAMPLE NEWS DIGEST", "SAMPLE CLOUD STORAGE"],
      ],
      ["Stopped", ["SAMPLE MEAL KIT"]],
    ]);
  });

  it("has Germany's own charges, and both countries' in one order in Combined", () => {
    expect(names("germany")).toEqual([
      ["Needs a Look", ["MUSTER MOBILFUNK"]],
      ["Recurring", ["Miete"]],
    ]);
    expect(names("combined").slice(0, 2)).toEqual([
      ["Needs a Look", ["SAMPLE GYM CLUB", "MUSTER MOBILFUNK", "Streaming"]],
      [
        "Recurring",
        ["Rent", "Miete", "SAMPLE POWER CO", "SAMPLE AUTO COVER", "SAMPLE NEWS DIGEST", "SAMPLE CLOUD STORAGE"],
      ],
    ]);
  });

  it("orders two of one cost by name", () => {
    const rows = ["SAMPLE B", "SAMPLE A"].flatMap((name) =>
      charges(name, "acct-card", [["2025-12-10", 1000], ["2026-12-10", 1000]]),
    );

    expect(ready("us", rows).groups[0].lines.map(({ title }) => title)).toEqual(["SAMPLE A", "SAMPLE B"]);
  });

  it("is a view with nothing in it when there are none", () => {
    expect(screenOf("us", [])).toEqual({ status: "empty" });
    expect(screenOf("germany", STREAM)).toEqual({ status: "empty" });
  });
});

describe("a charge", () => {
  it("shows its label over the bank text, its account, and a price that went up", () => {
    expect(lineOf("Streaming")).toEqual({
      id: "sample-stream-2",
      title: "Streaming",
      bankText: "SAMPLE STREAM",
      href: "/transactions?month=2026-12&account=acct-card&type=spending&category=cat-entertainment",
      cadence: "Monthly",
      account: "Sandbox Card · Ending 2222",
      category: "Entertainment",
      last: { amount: "$13.99", date: "Dec 9" },
      next: { text: "Jan 9, 2027", note: null },
      yearly: { amount: "$167.88", original: null, notes: [] },
      details: "Last $13.99, Dec 9 · Next Jan 9, 2027",
      flags: [{ kind: "price-up", text: "Price went from $11.99 to $13.99, up $2.00" }],
    });
  });

  it("says when its price went down", () => {
    const rows = charges("SAMPLE STREAM", "acct-card", [["2026-10-09", 1399], ["2026-11-09", 1399], ["2026-12-09", 1199]]);

    expect(lineOf("SAMPLE STREAM", "us", rows).flags).toEqual([
      { kind: "price-down", text: "Price went from $13.99 to $11.99, down $2.00" },
    ]);
  });

  it("that was missed says when it was expected, and a phone isn't told it's next", () => {
    expect(lineOf("SAMPLE GYM CLUB")).toMatchObject({
      // The month of its last charge, not this one.
      href: "/transactions?month=2026-10&account=acct-checking&type=spending&category=cat-health",
      next: { text: "Nov 20", note: null },
      details: "Last $42.00, Oct 20",
      flags: [{ kind: "missed", text: "Expected Nov 20, not charged" }],
    });
  });

  it("that isn't imported yet says so, and has no flag", () => {
    expect(lineOf("SAMPLE NEWS DIGEST")).toMatchObject({
      next: { text: "Not imported yet", note: "Due Dec 8" },
      details: "Last $9.00, Nov 8 · Not imported yet, due Dec 8",
      flags: [],
    });
  });

  it("whose amount varies has a yearly cost marked as a guess", () => {
    expect(lineOf("SAMPLE POWER CO")).toMatchObject({
      yearly: { amount: "about $1,077.51", notes: ["Amount varies"] },
      details: "Last $101.20, Dec 5 · Next Jan 5, 2027 · Amount varies",
    });
  });

  it("that stopped has no next date and no yearly cost", () => {
    expect(lineOf("SAMPLE MEAL KIT")).toMatchObject({
      next: null,
      yearly: null,
      details: "Last $64.00, Sep 14",
      flags: [{ kind: "stopped", text: "No charge since Sep 14" }],
    });
  });

  it("in euros shows them in Germany, and under the USD in Combined", () => {
    expect(lineOf("MUSTER MOBILFUNK", "germany").yearly).toEqual({ amount: "€275.88", original: null, notes: [] });
    expect(lineOf("MUSTER MOBILFUNK", "combined")).toMatchObject({
      last: { amount: "€22.99" },
      yearly: { amount: "$299.28", original: "€275.88" },
      flags: [{ kind: "price-up", text: "Price went from €19.99 to €22.99, up €3.00" }],
    });
  });

  it.each([
    ["split", "Split", "/transactions?month=2026-12&account=acct-card"],
    ["personal", "Personal", "/transactions?month=2026-12&account=acct-card&type=personal"],
    [null, null, "/transactions?month=2026-12&account=acct-card"],
  ])("of type %s has %s as its category, and opens its account's month", (type, category, href) => {
    const rows = STREAM.map((row) => ({ ...row, type, category_id: null }));

    expect(lineOf("Streaming", "us", rows)).toMatchObject({
      category,
      href,
      yearly: { amount: "$167.88" },
    });
  });
});

it("stops at an account it doesn't know, or one in another currency", () => {
  const foreign = STREAM.map((row) => ({ ...row, currency: "EUR" }));
  const lost = STREAM.map((row) => ({ ...row, account_id: "acct-gone" }));

  expect(() => screenOf("us", foreign)).toThrow(BudgetError);
  expect(() => screenOf("us", lost)).toThrow(BudgetError);
});
