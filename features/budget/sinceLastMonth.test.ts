import { describe, expect, it } from "vitest";
import { convertMoney } from "@/features/fx/convertMoney";
import { unlinked } from "./__fixtures__/unlinked";
import type { LedgerRow } from "./rows";
import { buildSinceLastMonth } from "./sinceLastMonth";

/** What the Since Last Month card says, from made-up rows. */

let rows = 0;

function usRow(postedOn: string, minor: number, extra: Partial<LedgerRow> = {}): LedgerRow {
  rows += 1;
  return unlinked({
    id: `row-${rows}`,
    postedOn,
    country: "US",
    account: "Sandbox Card",
    description: "SAMPLE GROCER",
    note: null,
    amount: { minor, currency: "USD" },
    base: { minor, currency: "USD" },
    type: "spending",
    category: "Groceries",
    ...extra,
  });
}

function germanRow(
  postedOn: string,
  minor: number,
  rate: string,
  extra: Partial<LedgerRow> = {},
): LedgerRow {
  const amount = { minor, currency: "EUR" };
  return usRow(postedOn, minor, {
    country: "DE",
    account: "Sandbox Girokonto",
    description: "MUSTER MARKT",
    amount,
    base: convertMoney(amount, rate, "USD"),
    ...extra,
  });
}

/** €1,180.00 at 1.11, then €1,245.00 at 1.052. */
const SEPTEMBER = [usRow("2026-09-03", -214550), germanRow("2026-09-08", -118000, "1.11")];
const OCTOBER = [usRow("2026-10-03", -201320), germanRow("2026-10-08", -124500, "1.052")];

/** October compared with September, seen in December unless the test says when. */
function card(now: LedgerRow[], before: LedgerRow[] | null, current = "2026-12") {
  return buildSinceLastMonth({ month: "2026-10", current }, now, before);
}

function changeOf(now: LedgerRow[], before: LedgerRow[], current?: string) {
  const { change } = card(now, before, current);
  if (change === null) throw new Error("Expected a change.");
  return change;
}

/** Such as "-$132.36" as -13236. */
const minorOf = (text: string) => Number(text.replace(/[^\d-]/g, ""));

const amountsOf = (now: LedgerRow[], before: LedgerRow[]) =>
  changeOf(now, before).lines.map(({ label, amount }) => [label, amount]);

describe("the change since last month", () => {
  it("says how much Spent changed, from what, and what each part did", () => {
    expect(card(OCTOBER, SEPTEMBER)).toEqual({
      comparedWith: "Combined, compared with September 2026",
      change: {
        soFar: null,
        amount: "-$132.36",
        caption: "Spent is lower than in September, when it was $3,455.30.",
        lines: [
          { label: "US spending", caption: null, amount: "-$132.30", isZero: false },
          {
            label: "Germany spending",
            caption: "Priced at September's average rate",
            amount: "+$72.15",
            isZero: false,
          },
          {
            label: "Currency effect",
            caption: "The euro averaged $1.0520 in October and $1.1100 in September.",
            amount: "-$72.21",
            isZero: false,
          },
        ],
        leftOut: null,
        hint: "The euro cost fewer dollars than in September, which lowered Spent by $72.21.",
      },
      message: null,
      review: null,
    });
  });

  it("says when the euro cost more, and Spent is higher", () => {
    const before = [usRow("2026-09-03", -100000), germanRow("2026-09-08", -100000, "1.08")];
    const now = [usRow("2026-10-03", -107500), germanRow("2026-10-08", -97500, "1.125")];
    const change = changeOf(now, before);

    expect(change.amount).toBe("+$91.88");
    expect(change.caption).toBe("Spent is higher than in September, when it was $2,080.00.");
    expect(change.lines.map(({ amount }) => amount)).toEqual(["+$75.00", "-$27.00", "+$43.88"]);
    expect(change.hint).toBe(
      "The euro cost more dollars than in September, which raised Spent by $43.88.",
    );
  });

  it("says so when nothing changed", () => {
    const same = changeOf([usRow("2026-10-03", -5000)], [usRow("2026-09-03", -5000)]);

    expect(same.amount).toBe("$0.00");
    expect(same.caption).toBe("Spent is the same as in September, when it was $50.00.");
  });

  it("names the right year across January", () => {
    const january = buildSinceLastMonth(
      { month: "2027-01", current: "2027-02" },
      [usRow("2027-01-05", -100)],
      [usRow("2026-12-05", -100)],
    );

    expect(january.comparedWith).toBe("Combined, compared with December 2026");
  });

  it("shows lines that add up, whatever rounding did", () => {
    const before = [
      usRow("2026-09-03", -250000),
      germanRow("2026-09-04", -4999, "1.0837"),
      germanRow("2026-09-05", -12345, "1.0912"),
      germanRow("2026-09-06", 1500, "1.0795"),
    ];
    const now = [
      usRow("2026-10-03", -243210),
      germanRow("2026-10-04", -8050, "1.0550"),
      germanRow("2026-10-05", -9999, "1.0601"),
    ];
    const { amount, lines } = changeOf(now, before);

    expect(amount).toBe("-$49.66");
    expect(lines.reduce((total, line) => total + minorOf(line.amount), 0)).toBe(minorOf(amount));
  });

  it("never shows a rate no row had, after a refund that nearly cancels the month", () => {
    const before = [germanRow("2026-09-04", -10000, "1.1000"), germanRow("2026-09-20", 9900, "1.0500")];

    expect(changeOf(OCTOBER, before).lines[2].caption).toBe(
      "The euro averaged $1.0520 in October and $1.0751 in September.",
    );
  });
});

describe("the month in progress", () => {
  it("says so before the figure, and in the caption", () => {
    expect(changeOf(OCTOBER, SEPTEMBER, "2026-10")).toMatchObject({
      soFar: "October isn't over, so its spending so far is compared with all of September.",
      caption: "Spent so far is lower than in September, when it was $3,455.30.",
    });
  });

  it("isn't said of a month that's over", () => {
    expect(changeOf(OCTOBER, SEPTEMBER, "2026-11").soFar).toBeNull();
  });
});

describe("a country with nothing in one of the months", () => {
  it("keeps the lines and says why, with no euro spending this month", () => {
    const change = changeOf([usRow("2026-10-03", -10000)], [germanRow("2026-09-08", -80000, "1.10")]);

    expect(change.lines).toEqual([
      { label: "US spending", caption: null, amount: "+$100.00", isZero: false },
      {
        label: "Germany spending",
        caption: "Priced at September's average rate",
        amount: "-$880.00",
        isZero: false,
      },
      {
        label: "Currency effect",
        caption: "No Germany spending is counted in October, so the rate had nothing to change.",
        amount: "$0.00",
        isZero: true,
      },
    ]);
    expect(change.hint).toBeNull();
  });

  it("counts it all as spending, and says why, with no euro spending last month", () => {
    const change = changeOf([germanRow("2026-10-08", -50000, "1.09")], [usRow("2026-09-03", -7000)]);

    expect(change.lines.slice(1)).toEqual([
      {
        label: "Germany spending",
        caption: "Priced at October's rates",
        amount: "+$545.00",
        isZero: false,
      },
      {
        label: "Currency effect",
        caption: "No Germany spending is counted in September, so there's no rate to compare with.",
        amount: "$0.00",
        isZero: true,
      },
    ]);
    expect(change.hint).toBeNull();
  });

  it("shows no lines with no euro spending in either month, because one would repeat the change", () => {
    const change = changeOf([usRow("2026-10-03", -2535)], [usRow("2026-09-03", -10000)]);

    expect(change).toMatchObject({
      amount: "-$74.65",
      lines: [],
      leftOut: "No Germany spending is counted in either month, so all of it is US spending.",
      hint: null,
    });
  });

  it("leaves the US line out with no US spending in either month", () => {
    const now = [germanRow("2026-10-08", -10000, "1.05")];
    const before = [germanRow("2026-09-08", -10000, "1.10")];

    expect(amountsOf(now, before)).toEqual([
      ["Germany spending", "$0.00"],
      ["Currency effect", "-$5.00"],
    ]);
    expect(changeOf(now, before).leftOut).toBe("No US spending is counted in either month.");
  });

  it.each<[string, LedgerRow[], LedgerRow[], string]>([
    ["this month", [OCTOBER[1]], SEPTEMBER, "October"],
    ["last month", OCTOBER, [SEPTEMBER[1]], "September"],
  ])("says which month has no US spending, when it's %s alone", (_when, now, before, month) => {
    const change = changeOf(now, before);

    expect(change.leftOut).toBe(`No US spending is counted in ${month}.`);
    // The figures stand as they are.
    expect(change.lines.map(({ label }) => label)).toEqual(["US spending", "Germany spending", "Currency effect"]);
  });

  it("names each country's month when one has none in each", () => {
    const change = changeOf([germanRow("2026-10-08", -50000, "1.09")], [usRow("2026-09-03", -7000)]);

    expect(change.leftOut).toBe("No US spending is counted in October.");
    expect(change.lines[2].caption).toContain("No Germany spending is counted in September,");
  });

  it("says it of a month whose US rows all need review, because none of them counts", () => {
    const waiting = usRow("2026-10-03", -9900, { type: null, category: null });

    expect(changeOf([OCTOBER[1], waiting], SEPTEMBER).leftOut).toBe("No US spending is counted in October.");
  });

  it("says nothing of a month whose US rows come to $0", () => {
    const even = [-5000, 5000].map((minor) => usRow("2026-10-04", minor));

    expect(changeOf([...even, OCTOBER[1]], SEPTEMBER).leftOut).toBeNull();
  });

  it("keeps a country whose rows come to $0", () => {
    const now = [usRow("2026-10-03", -10000), ...[-5000, 5000].map((minor) => germanRow("2026-10-04", minor, "1.05"))];

    expect(amountsOf(now, [usRow("2026-09-03", -10000)])).toHaveLength(3);
  });
});

describe("the hint", () => {
  it("isn't there when the rates shown say the opposite of the amount", () => {
    // More came back than was spent, so a dearer euro lowered Spent.
    const now = [germanRow("2026-10-08", 10000, "1.10")];
    const before = [germanRow("2026-09-08", -10000, "1.05")];
    const change = changeOf(now, before);

    expect(change.lines.at(-1)).toMatchObject({
      amount: "-$5.00",
      caption: "The euro averaged $1.1000 in October and $1.0500 in September.",
    });
    expect(change.hint).toBeNull();
  });

  it("isn't there when one month has too few euros for its rate to be sure", () => {
    // €1.10 at 1.0837 is saved as $1.19, which makes it 1.0818. So the euro looks
    // dearer in October, at 1.0825, when it was cheaper.
    const small = [germanRow("2026-09-08", -110, "1.0837")];
    const change = changeOf([germanRow("2026-10-08", -200000, "1.0825")], small);

    expect(change.lines.at(-1)).toMatchObject({
      amount: "+$1.36",
      caption: "The euro averaged $1.0825 in October and $1.0818 in September.",
    });
    expect(change.hint).toBeNull();
  });

  it.each([
    [-9999, false],
    [-10000, true],
  ])("with %i cents in each month is there: %s", (minor, isThere) => {
    const change = changeOf(
      [germanRow("2026-10-08", minor, "1.05")],
      [germanRow("2026-09-08", minor, "1.10")],
    );

    expect(change.hint !== null).toBe(isThere);
  });

  it("isn't there for a cent of rounding at rates that look the same", () => {
    // Each €0.05 is $0.054 at 1.08, saved as $0.05, so two of them come out a cent short.
    const now = [-100000, -5, -5].map((minor) => germanRow("2026-10-03", minor, "1.08"));
    const change = changeOf(now, [germanRow("2026-09-08", -100000, "1.08")]);

    expect(change.lines.at(-1)).toMatchObject({
      amount: "-$0.01",
      caption: "The euro averaged $1.0800 in October and $1.0800 in September.",
    });
    expect(change.hint).toBeNull();
  });
});

describe("nothing to compare", () => {
  it.each<[string, LedgerRow[], LedgerRow[], string]>([
    ["last month", OCTOBER, [], "September"],
    ["this month", [], SEPTEMBER, "October"],
    ["either month", [], [], "September or October"],
  ])("says so with no spending that counts in %s, and gives no figure", (_name, now, before, months) => {
    expect(card(now, before)).toEqual({
      comparedWith: "Combined, compared with September 2026",
      change: null,
      message: `No spending is counted in ${months}, so there's nothing to compare.`,
      review: null,
    });
  });

  it("says so when last month's rows couldn't be read", () => {
    expect(card(OCTOBER, null)).toEqual({
      comparedWith: "Combined, compared with September 2026",
      change: null,
      message:
        "September's rows can't be loaded, so there's nothing to compare with. Reload the page to try again.",
      review: null,
    });
  });
});

describe("last month's rows that need review", () => {
  const waiting = (day: string) => usRow(`2026-09-${day}`, -9900, { type: null, category: null });

  it("are counted in one line, in either country, and in no figure", () => {
    const noCategory = germanRow("2026-09-12", -5000, "1.11", { category: null });
    const before = [...SEPTEMBER, waiting("10"), noCategory];

    expect(card(OCTOBER, before)).toEqual({
      ...card(OCTOBER, SEPTEMBER),
      review: "2 rows in September need review and aren't counted.",
    });
  });

  it("are said for one row, and when they're all there is", () => {
    expect(card(OCTOBER, [waiting("10")])).toMatchObject({
      change: null,
      review: "1 row in September needs review and isn't counted.",
    });
  });

  it("don't include this month's, which the page counts itself", () => {
    const now = [...OCTOBER, usRow("2026-10-10", -9900, { type: null, category: null })];

    // The trend's rows, which hold both months.
    expect(card(now, [...SEPTEMBER, ...now]).review).toBeNull();
  });
});
