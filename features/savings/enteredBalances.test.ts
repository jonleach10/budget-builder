import { describe, expect, it } from "vitest";
import { lastDayOf, lastMonths } from "@/features/budget/months";
import { balancesAt, type SavingsEntry, type SavingsRow } from "./balancesAt";

/** What `balancesAt` makes of the balances the owner enters. Every figure here is made up. */

const GERMAN = { id: "acct-de", country: "DE", currency: "EUR" } as const;
const CHASE = { id: "acct-us", country: "US", currency: "USD" } as const;

type Move = readonly [postedOn: string, amountMinor: number, balanceMinor?: number | null];
type Entered = readonly [on: string, amountMinor: number];

const rowsOn = (accountId: string, moves: readonly Move[]): SavingsRow[] =>
  moves.map(([postedOn, amountMinor, balanceMinor = null]) => ({
    accountId,
    postedOn,
    amountMinor,
    baseMinor: amountMinor,
    balanceMinor,
  }));

const entriesOn = (accountId: string, entered: readonly Entered[]): SavingsEntry[] =>
  entered.map(([on, amountMinor]) => ({ id: `entry-${on}`, accountId, on, amountMinor }));

/** As [amount, its day, "bank" or the entry's day, rows from the entry], or null. */
function held(
  account: typeof GERMAN | typeof CHASE,
  moves: readonly Move[],
  entered: readonly Entered[],
) {
  const at = balancesAt({
    accounts: [account],
    rows: rowsOn(account.id, moves),
    entries: entriesOn(account.id, entered),
  });
  return (date: string) => {
    const [{ balance }] = at(date);
    if (balance === null) return null;
    const { amount, on, source } = balance;
    return source === "bank"
      ? [amount.minor, on, "bank"]
      : [amount.minor, on, source.enteredOn, source.rows];
  };
}

describe("one entry, at a bank that gives no balance", () => {
  const at = held(
    GERMAN,
    [
      // Out of order, as they can be read.
      ["2026-10-20", -500],
      ["2026-08-10", 1_000],
      ["2026-10-01", 300],
      ["2026-09-15", -2_000],
      ["2026-11-04", 40],
    ],
    [["2026-10-01", 100_000]],
  );

  it.each([
    ["on its own day, with that day's rows inside it", "2026-10-01", [100_000, "2026-10-01", "2026-10-01", 0]],
    ["a month-end after it", "2026-10-31", [99_500, "2026-10-20", "2026-10-01", 1]],
    ["the newest month", "2026-11-30", [99_540, "2026-11-04", "2026-10-01", 2]],
    ["the month-end before it, less the entry day's row", "2026-09-30", [99_700, "2026-09-15", "2026-10-01", 1]],
    ["two month-ends before it", "2026-08-31", [101_700, "2026-08-10", "2026-10-01", 2]],
  ])("gives the balance %s", (_when, date, expected) => {
    expect(at(date)).toEqual(expected);
  });

  it("gives none before the first row, because earlier ones can be missing", () => {
    expect(at("2026-08-09")).toBeNull();
    expect(at("2026-08-10")).not.toBeNull();
  });

  it("has its account's currency", () => {
    const data = { accounts: [GERMAN], rows: [], entries: entriesOn(GERMAN.id, [["2026-10-01", 5]]) };

    expect(balancesAt(data)("2026-10-31")[0].balance?.amount).toEqual({ minor: 5, currency: "EUR" });
  });

  it("stands on its own with no rows, from its day on", () => {
    const alone = held(GERMAN, [], [["2026-10-01", -250]]);

    expect(alone("2026-12-31")).toEqual([-250, "2026-10-01", "2026-10-01", 0]);
    expect(alone("2026-09-30")).toBeNull();
  });
});

describe("several entries", () => {
  // The two don't agree with the rows between them, as after a missing statement.
  const at = held(
    GERMAN,
    [
      ["2026-08-10", 1],
      ["2026-09-10", 100],
      ["2026-10-10", 1_000],
    ],
    [
      ["2026-10-30", 90_000],
      ["2026-08-31", 50_000],
    ],
  );

  it("each count for the dates they're closest to, on both sides", () => {
    expect(at("2026-08-31")).toEqual([50_000, "2026-08-31", "2026-08-31", 0]);
    expect(at("2026-09-20")).toEqual([50_100, "2026-09-10", "2026-08-31", 1]);
    expect(at("2026-10-05")).toEqual([89_000, "2026-09-10", "2026-10-30", 1]);
    expect(at("2026-12-31")).toEqual([90_000, "2026-10-30", "2026-10-30", 0]);
  });

  it("go to the newer one when both are as close", () => {
    // 30 days from each.
    expect(at("2026-09-30")).toEqual([89_000, "2026-09-10", "2026-10-30", 1]);
  });

  it("go to the earlier one before the first row, however close the later one is", () => {
    const early = held(GERMAN, [["2026-08-10", 1_000]], [["2026-06-30", 70_000], ["2026-08-20", 80_000]]);

    expect(early("2026-08-09")).toEqual([70_000, "2026-06-30", "2026-06-30", 0]);
    expect(early("2026-08-15")).toEqual([80_000, "2026-08-10", "2026-08-20", 0]);
  });

  it("keep to their own account", () => {
    const [us, german] = balancesAt({
      accounts: [CHASE, GERMAN],
      rows: [],
      entries: entriesOn(GERMAN.id, [["2026-10-01", 100]]),
    })("2026-10-31");

    expect(us.balance).toBeNull();
    expect(german.balance?.amount.minor).toBe(100);
  });
});

describe("an entry and the bank's own balance", () => {
  const moves: readonly Move[] = [
    ["2026-10-05", 25_000, 85_000],
    ["2026-10-31", 312, 85_312],
    ["2026-11-03", -5_312, 80_000],
  ];

  it.each([
    ["the entry, when it's newer", "2026-11-10", "2026-11-30", [79_000, "2026-11-10", "2026-11-10", 0]],
    ["the entry, on the bank's own day", "2026-11-03", "2026-11-30", [79_000, "2026-11-03", "2026-11-03", 0]],
    ["the bank's, when that's newer", "2026-11-01", "2026-11-30", [80_000, "2026-11-03", "bank"]],
    ["the entry, on a date between the two", "2026-11-01", "2026-11-02", [79_000, "2026-11-01", "2026-11-01", 0]],
    ["the bank's, on a date before the entry", "2026-11-10", "2026-10-31", [85_312, "2026-10-31", "bank"]],
    ["the bank's, however near a later entry is", "2026-11-01", "2026-10-30", [85_000, "2026-10-05", "bank"]],
  ])("give %s", (_which, enteredOn, date, expected) => {
    expect(held(CHASE, moves, [[enteredOn, 79_000]])(date)).toEqual(expected);
  });

  it("give the entry, worked back, on a date before both that has rows", () => {
    // The first row has no balance from the bank, so the bank's starts on October 5.
    const rows: readonly Move[] = [["2026-09-28", 100, null], ...moves];

    expect(held(CHASE, rows, [])("2026-09-30")).toBeNull();
    expect(held(CHASE, rows, [["2026-10-20", 84_000]])("2026-09-30")).toEqual([
      59_000,
      "2026-09-28",
      "2026-10-20",
      1,
    ]);
  });

  describe("around a day the bank's rows can't settle", () => {
    const unsettled: readonly Move[] = [
      ["2026-10-05", 25_000, 85_000],
      ["2026-10-12", -500, null],
    ];

    it("count that day's rows from an entry before it", () => {
      expect(held(CHASE, unsettled, [["2026-10-10", 84_000]])("2026-10-31")).toEqual([
        83_500,
        "2026-10-12",
        "2026-10-10",
        1,
      ]);
    });

    it("don't take the day as the bank's, so the settled day before it is compared", () => {
      expect(held(CHASE, unsettled, [["2026-10-01", 1]])("2026-10-31")).toEqual([
        85_000,
        "2026-10-05",
        "bank",
      ]);
    });
  });
});

it("works through the rows once, however many month-ends are asked for", () => {
  let looks = 0;
  const rows = rowsOn(GERMAN.id, [["2025-12-05", 100], ["2026-06-05", 100], ["2026-11-05", 100]]);
  const counted = rows.map((row) => ({
    ...row,
    get postedOn() {
      looks += 1;
      return row.postedOn;
    },
    get amountMinor() {
      looks += 1;
      return row.amountMinor;
    },
  }));

  const at = balancesAt({
    accounts: [GERMAN],
    rows: counted,
    entries: entriesOn(GERMAN.id, [["2026-06-30", 1_000]]),
  });
  const once = looks;
  const months = lastMonths("2026-12", 12).map((month) => at(lastDayOf(month))[0].balance?.amount.minor);

  // January to May, June to October, then the two after November's row.
  expect(months).toEqual([...Array(5).fill(900), ...Array(5).fill(1_000), 1_100, 1_100]);
  expect(once).toBeGreaterThan(0);
  expect(looks).toBe(once);
});
