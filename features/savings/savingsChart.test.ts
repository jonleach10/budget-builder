import { describe, expect, it } from "vitest";
import { lastMonths } from "@/features/budget/months";
import type { BudgetView } from "@/features/budget/screenParams";
import type { RatesByDate } from "@/features/fx/findRate";
import type { SavingsEntry, SavingsRow } from "./balancesAt";
import { buildSavingsTrend, type NamedSavingsData } from "./savingsChart";

/** Every account, date and amount here is made up. */

const CHASE = { id: "acct-us", name: "Chase Savings", country: "US", currency: "USD" } as const;
const GERMAN = { id: "acct-de", name: "Commerzbank Savings", country: "DE", currency: "EUR" } as const;

/** December 2025 to November 2026. */
const MONTHS = lastMonths("2026-11", 12);
const [DECEMBER, NOVEMBER] = [0, 11];

/** The bank's balance is on the US rows alone. The German ones were saved at 1.10. */
const usRow = (postedOn: string, minor: number, balance: number | null): SavingsRow => ({
  accountId: CHASE.id,
  postedOn,
  amountMinor: minor,
  baseMinor: minor,
  balanceMinor: balance,
});
const germanRow = (postedOn: string, minor: number): SavingsRow => ({
  accountId: GERMAN.id,
  postedOn,
  amountMinor: minor,
  baseMinor: Math.round(minor * 1.1),
  balanceMinor: null,
});
const entry = (on: string, amountMinor: number): SavingsEntry => ({
  id: `entry-${on}`,
  accountId: GERMAN.id,
  on,
  amountMinor,
});

const US_ROWS = [
  usRow("2025-11-20", 100, 500_000),
  usRow("2025-12-15", 10_000, 510_000),
  usRow("2026-03-10", 20_000, 530_000),
  usRow("2026-10-31", -5_000, 525_000),
];
const GERMAN_ROWS = [
  germanRow("2025-11-05", 700),
  germanRow("2025-12-10", 30_000),
  germanRow("2026-05-10", -10_000),
];
const DATA: NamedSavingsData = {
  accounts: [CHASE, GERMAN],
  rows: [...US_ROWS, ...GERMAN_ROWS],
  entries: [],
};
const ENTERED: NamedSavingsData = { ...DATA, entries: [entry("2026-06-30", 200_000)] };

type Options = { saved?: readonly number[] | null; data?: NamedSavingsData; rates?: RatesByDate };

function trend(view: BudgetView, { saved = null, data = DATA, rates = {} }: Options = {}) {
  const currency = view === "germany" ? "EUR" : "USD";
  return buildSavingsTrend({ view, months: MONTHS, currency }, saved, data, rates);
}

function shown(view: BudgetView, options?: Options) {
  const built = trend(view, options);
  if (built === null) throw new Error("Expected a chart.");
  const valuesOf = (key: string) =>
    built.layout.columns.map(({ readouts }) => readouts.find((line) => line.key === key)?.value);
  return { ...built, savings: valuesOf("savings"), brokerage: valuesOf("brokerage") };
}

/** A figure for each month, as runs of [figure, how many months]. */
const runs = (...parts: readonly (readonly [string, number])[]) =>
  parts.flatMap(([text, count]) => Array<string>(count).fill(text));

/** 1,000.00 a month to brokerage from March on, less 250.00 back in July. */
const SAVED = [0, 0, 0, 100_000, 100_000, 100_000, 100_000, -25_000, 0, 0, 0, 0];

describe("the Savings line, as balances", () => {
  it("shows each month-end's, when every savings account in the view has one", () => {
    const { savings, note } = shown("us");

    expect(savings).toEqual(runs(["$5,100.00", 3], ["$5,300.00", 7], ["$5,250.00", 2]));
    expect(note).toBe(
      "Savings shows month-end balances. They're complete up to Oct 31. After that, an account with no newer balance counts at its last one.",
    );
  });

  it("gives no day once every account's balance is from the current month", () => {
    const rows = [...US_ROWS, usRow("2026-11-02", 100, 525_100)];

    expect(shown("us", { data: { ...DATA, rows } }).note).toBe("Savings shows month-end balances.");
  });

  it("works a German one out from an entry, on both sides of it", () => {
    const { savings, note } = shown("germany", { data: ENTERED });

    // The €100.00 that left in May was still there before it.
    expect(savings).toEqual(runs(["€2,100.00", 5], ["€2,000.00", 7]));
    expect(note).toBe(
      "Savings shows month-end balances. They're complete up to Jun 30. After that, an account with no newer balance counts at its last one.",
    );
  });

  it("converts Germany's at the newest saved rate on or before each month-end, in Combined", () => {
    const rates = { "2025-12-30": "1.10", "2026-06-29": "1.20", "2026-07-01": "1.50", "2026-08-15": "1.05" };
    const { savings } = shown("combined", { data: ENTERED, rates });

    // December: 5,100.00 and 2,100.00 at 1.10. June: 5,300.00 and 2,000.00 at 1.20,
    // because July's rate is later. November: 5,250.00 and 2,000.00 at August's 1.05.
    expect([savings[DECEMBER], savings[6], savings[NOVEMBER]]).toEqual([
      "$7,410.00",
      "$7,700.00",
      "$7,350.00",
    ]);
  });

  it("starts at the first month with a balance for every account, with no dot before it", () => {
    const later = {
      ...DATA,
      accounts: [CHASE, { ...CHASE, id: "acct-new", name: "New Savings" }],
      rows: [...US_ROWS, { ...usRow("2026-09-02", 1_000, 1_000), accountId: "acct-new" }],
    };
    const { savings, note, layout } = shown("us", { data: later });

    expect(savings).toEqual(runs(["No balance yet", 9], ["$5,310.00", 1], ["$5,260.00", 2]));
    // The new account's one row is the older of the two.
    expect(note).toBe(
      "Savings shows month-end balances from September 2026, the first month with one for every savings account. " +
        "They're complete up to Sep 2. After that, an account with no newer balance counts at its last one.",
    );
    expect(layout.series[0].dots).toHaveLength(3);
    expect(layout.series[0].segments).toHaveLength(1);
    expect(layout.columns[DECEMBER].description).toBe("December 2025: savings no balance yet");
  });

  it("starts at the first month with a rate, when that's what's missing", () => {
    const { savings, note } = shown("combined", { data: ENTERED, rates: { "2026-10-05": "1.10" } });

    expect(savings).toEqual(runs(["No EUR rate", 10], ["$7,450.00", 2]));
    expect(note).toBe(
      "Savings shows month-end balances from October 2026, the first month with a saved EUR rate. " +
        "They're complete up to Jun 30. After that, an account with no newer balance counts at its last one.",
    );
  });

  it("needs no rate in Combined when no German account is marked as savings", () => {
    const { savings } = shown("combined", { data: { ...DATA, accounts: [CHASE] } });

    expect(savings[NOVEMBER]).toBe("$5,250.00");
  });
});

describe("the Savings line, as change", () => {
  it("adds up the rows since the first month, not the ones before it, with a sign", () => {
    const { savings, note } = shown("germany");

    expect(savings).toEqual(runs(["+€300.00", 5], ["+€200.00", 7]));
    expect(note).toBe(
      "Savings shows the change since December 1, 2025, because Commerzbank Savings has no balance yet.",
    );
  });

  it("uses each row's own saved USD amount in Combined, and names the country", () => {
    const { savings, note } = shown("combined", { rates: { "2025-12-01": "1.50" } });

    // 100.00 and €300.00 at its saved 1.10, whatever rate is saved for the day now.
    expect(savings).toEqual(
      runs(["+$430.00", 3], ["+$630.00", 2], ["+$520.00", 5], ["+$470.00", 2]),
    );
    expect(note).toBe(
      "Savings shows the change since December 1, 2025, because Germany has no balance yet.",
    );
  });

  it("is what Combined shows with no rate at all, which needs none", () => {
    const { savings, note } = shown("combined", { data: ENTERED });

    expect(savings[NOVEMBER]).toBe("+$470.00");
    expect(note).toBe(
      "Savings shows the change since December 1, 2025, because no EUR rate was found.",
    );
  });

  it("names every country, or every account, that has no balance", () => {
    const bare = { ...DATA, rows: GERMAN_ROWS };
    expect(shown("combined", { data: bare }).note).toContain(
      "because the US and Germany have no balance yet.",
    );

    const three = [GERMAN, { ...GERMAN, id: "b", name: "Tax Savings" }, { ...GERMAN, id: "c", name: "Rainy Day" }];
    expect(shown("germany", { data: { ...DATA, accounts: three } }).note).toContain(
      "because Commerzbank Savings, Tax Savings and Rainy Day have no balance yet.",
    );
  });

  it("can fall below zero, with a minus sign", () => {
    const data = { ...DATA, rows: [germanRow("2025-12-01", 0), germanRow("2026-02-01", -5_000)] };

    expect(shown("germany", { data }).savings).toEqual(runs(["€0.00", 2], ["-€50.00", 10]));
  });

  it("starts at the first row's month, with no figure or dot before it, and keeps the total after it", () => {
    const data = { ...DATA, rows: [germanRow("2026-09-09", 5_000)] };
    const { savings, note, layout } = shown("germany", { data });

    // October and November have no rows, and still show what's there so far.
    expect(savings).toEqual(runs(["No rows yet", 9], ["+€50.00", 3]));
    expect(note).toBe(
      "Savings shows the change since September 1, 2026, because Commerzbank Savings has no balance yet.",
    );
    expect(layout.series[0].dots).toHaveLength(3);
    expect(layout.series[0].segments).toHaveLength(1);
    expect(layout.columns[DECEMBER].description).toBe("December 2025: savings no rows yet");
  });

  it("starts at the window's start when the first row is older, though the window has none", () => {
    const data = { ...DATA, rows: [germanRow("2025-11-05", 700)] };
    const { savings, note } = shown("germany", { data });

    expect(savings).toEqual(runs(["€0.00", 12]));
    expect(note).toContain("since December 1, 2025,");
  });

  it("starts at the first row of any account in the view, and of no other", () => {
    const rows = [usRow("2026-03-10", 20_000, null), germanRow("2026-09-09", 5_000)];
    const data = { ...DATA, rows };

    // $200.00, then €50.00 at its saved 1.10.
    expect(shown("combined", { data }).savings).toEqual(
      runs(["No rows yet", 3], ["+$200.00", 6], ["+$255.00", 3]),
    );
    expect(shown("germany", { data }).savings).toEqual(runs(["No rows yet", 9], ["+€50.00", 3]));
  });

  it.each([
    ["no balance", "germany", [], "Commerzbank Savings has no balance yet"],
    ["an entry and no rate", "combined", [entry("2026-06-30", 200_000)], "no EUR rate was found"],
  ] as const)("has no figure at all with no rows, %s", (_how, view, entries, why) => {
    const { savings, note, layout } = shown(view, {
      data: { accounts: [GERMAN], rows: [], entries },
    });

    expect(savings).toEqual(runs(["No rows yet", 12]));
    expect(layout.series[0].dots).toEqual([]);
    expect(note).toBe(`Savings has no figures, because ${why} and there are no rows to count.`);
  });
});

describe("the Brokerage line", () => {
  it("adds up the Saved rows since the first month, dashed, with a sign", () => {
    const { brokerage, layout, note } = shown("us", { saved: SAVED });

    expect(brokerage).toEqual([
      ...runs(["$0.00", 3]),
      "+$1,000.00",
      "+$2,000.00",
      "+$3,000.00",
      ...runs(["+$4,000.00", 1], ["+$3,750.00", 5]),
    ]);
    expect(layout.series.map(({ key, dashed }) => [key, dashed])).toEqual([
      ["savings", undefined],
      ["brokerage", true],
    ]);
    expect(note).toBe(
      "Savings shows month-end balances. They're complete up to Oct 31. After that, an account with no newer balance counts at its last one. " +
        "Brokerage shows money moved in since December 1, 2025, not market value.",
    );
  });

  it("says the start once when Savings has said it", () => {
    expect(shown("combined", { saved: SAVED }).note).toBe(
      "Savings shows the change since December 1, 2025, because Germany has no balance yet. Brokerage shows money moved in, not market value.",
    );
  });

  it.each([
    [
      "starts later",
      [germanRow("2026-09-09", 5_000)],
      "Savings shows the change since September 1, 2026, because Commerzbank Savings has no balance yet.",
    ],
    [
      "has no figures",
      [],
      "Savings has no figures, because Commerzbank Savings has no balance yet and there are no rows to count.",
    ],
  ])("says its own start when Savings %s", (_how, rows, sentence) => {
    expect(shown("germany", { saved: SAVED, data: { ...DATA, rows } }).note).toBe(
      `${sentence} Brokerage shows money moved in since December 1, 2025, not market value.`,
    );
  });

  it("isn't there, and nor is its sentence, when the view has no Saved row", () => {
    const { layout, note } = shown("us");

    expect(layout.series.map(({ key }) => key)).toEqual(["savings"]);
    expect(note).not.toContain("Brokerage");
  });

  it("stands alone when no account is marked as savings, and there's no chart with neither", () => {
    const none = { ...DATA, accounts: [] };
    const { layout, note } = shown("us", { saved: SAVED, data: none });

    expect(layout.series.map(({ key }) => key)).toEqual(["brokerage"]);
    expect(note).toBe("Brokerage shows money moved in since December 1, 2025, not market value.");
    expect(trend("us", { data: none })).toBeNull();
    // Its one account is the other country's.
    expect(trend("germany", { data: { ...DATA, accounts: [CHASE] } })).toBeNull();
  });
});

it("names nothing German in the US view", () => {
  for (const data of [DATA, ENTERED]) {
    expect(JSON.stringify(trend("us", { data, saved: SAVED }))).not.toMatch(
      /German|Commerzbank|EUR|€|acct-/,
    );
  }
});
