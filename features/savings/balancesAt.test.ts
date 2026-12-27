import { describe, expect, it } from "vitest";
import { addFingerprints, sha256Hex } from "@/features/import/fingerprint";
import { balancesAt, type SavingsRow } from "./balancesAt";

/** Every account, date and amount here is made up. */

const CHASE = { id: "acct-us", country: "US", currency: "USD" } as const;
const GERMAN = { id: "acct-de", country: "DE", currency: "EUR" } as const;

/** A row that moved `amountMinor` and left `balanceMinor`, as the bank reports it. */
function row(
  postedOn: string,
  amountMinor: number,
  balanceMinor: number | null,
  accountId: string = CHASE.id,
): SavingsRow {
  return { accountId, postedOn, amountMinor, baseMinor: amountMinor, balanceMinor };
}

/** What the Chase account held at the end of a date, as [amount, day], or null. */
function heldAt(date: string, rows: readonly SavingsRow[]) {
  const [{ balance }] = balancesAt({ accounts: [CHASE], rows, entries: [] })(date);
  return balance === null ? null : [balance.amount.minor, balance.on];
}

/** Every order the same rows could be read in. */
function everyOrder<Item>(items: readonly Item[]): Item[][] {
  if (items.length < 2) return [[...items]];
  return items.flatMap((first, index) =>
    everyOrder(items.filter((_, other) => other !== index)).map((rest) => [first, ...rest]),
  );
}

describe("balancesAt", () => {
  const rows = [
    row("2026-09-28", 10_000, 60_000),
    row("2026-10-05", 25_000, 85_000),
    row("2026-10-31", 312, 85_312),
    row("2026-11-03", -5_312, 80_000),
  ];

  it("gives the bank's balance on the newest day, with its currency, day and source", () => {
    expect(balancesAt({ accounts: [CHASE], rows, entries: [] })("2026-11-30")).toEqual([
      {
        account: CHASE,
        balance: { amount: { minor: 80_000, currency: "USD" }, on: "2026-11-03", source: "bank" },
      },
    ]);
  });

  it.each([
    ["a past month's end, with a row on it", "2026-10-31", [85_312, "2026-10-31"]],
    ["the day before that row", "2026-10-30", [85_000, "2026-10-05"]],
    ["a month's end with no row on it", "2026-09-30", [60_000, "2026-09-28"]],
    ["the first row's own day", "2026-09-28", [60_000, "2026-09-28"]],
  ])("gives the balance at %s", (_name, date, expected) => {
    expect(heldAt(date, rows)).toEqual(expected);
  });

  it("has none before the first row", () => {
    expect(heldAt("2026-09-27", rows)).toBeNull();
  });

  it("has none for an account with no rows, or with rows the bank gave no balance", () => {
    expect(heldAt("2026-11-30", [])).toBeNull();
    expect(heldAt("2026-11-30", [row("2026-10-05", 25_000, null)])).toBeNull();
  });

  it("keeps accounts apart, and lists one with no balance", () => {
    const both = [...rows, row("2026-11-20", 100, 100, "acct-other")];

    const found = balancesAt({ accounts: [GERMAN, CHASE], rows: both, entries: [] })("2026-11-30");

    expect(found.map(({ account, balance }) => [account.id, balance?.amount.minor])).toEqual([
      ["acct-de", undefined],
      ["acct-us", 80_000],
    ]);
  });

  it("can be zero or below zero, which isn't the same as none", () => {
    expect(heldAt("2026-10-31", [row("2026-10-05", -5_000, 0)])).toEqual([0, "2026-10-05"]);
    expect(heldAt("2026-10-31", [row("2026-10-05", -5_000, -1_200)])).toEqual([
      -1_200,
      "2026-10-05",
    ]);
  });
});

describe("a day with several rows", () => {
  const DAY = "2026-10-15";
  /** Read in every order, because stored rows don't keep the statement's. */
  function endsAt(day: readonly SavingsRow[], before: readonly SavingsRow[] = []) {
    const found = everyOrder(day).map((order) => heldAt("2026-10-31", [...order, ...before]));
    for (const each of found) expect(each).toEqual(found[0]);
    return found[0];
  }

  it("ends at the balance no other row goes on from", () => {
    expect(
      endsAt([row(DAY, 25_000, 75_000), row(DAY, -4_000, 71_000), row(DAY, 312, 71_312)]),
    ).toEqual([71_312, DAY]);
  });

  it("ends right when the balance passed through the same figure twice", () => {
    // 500 to 600 to 550 to 600: a row goes on from 600, and the day still ends there.
    expect(
      endsAt([row(DAY, 10_000, 60_000), row(DAY, -5_000, 55_000), row(DAY, 5_000, 60_000)]),
    ).toEqual([60_000, DAY]);
  });

  it("takes two equal transfers as two, by the balance each one left", () => {
    expect(endsAt([row(DAY, 10_000, 60_000), row(DAY, 10_000, 70_000)])).toEqual([70_000, DAY]);
  });

  it("isn't put off by a row that moved nothing", () => {
    expect(endsAt([row(DAY, 0, 60_000), row(DAY, 10_000, 60_000)])).toEqual([60_000, DAY]);
    expect(endsAt([row(DAY, 0, 60_000)])).toEqual([60_000, DAY]);
  });
});

describe("a day whose rows aren't one chain", () => {
  const DAY = "2026-10-15";
  const before = row("2026-10-10", 1_000, 50_000);

  it("isn't certain after two equal transfers with an import between them", async () => {
    const transfer = (minor: number) => ({
      postedOn: DAY,
      amount: { minor: 10_000, currency: "USD" },
      description: "SAMPLE TRANSFER",
      balance: { minor, currency: "USD" },
    });
    // The bank's files have the newest row first. A stored fingerprint is skipped.
    const stored = new Map<string, SavingsRow>();
    for (const file of [[transfer(60_000)], [transfer(70_000), transfer(60_000)]]) {
      for (const { fingerprint, balance } of await addFingerprints(file, CHASE.id, sha256Hex)) {
        if (!stored.has(fingerprint)) stored.set(fingerprint, row(DAY, 10_000, balance?.minor ?? null));
      }
    }

    // The bank says 700, and no stored row does.
    expect([...stored.values()].map(({ balanceMinor }) => balanceMinor)).toEqual([60_000, 60_000]);
    expect(heldAt("2026-10-31", [before, ...stored.values()])).toEqual([50_000, "2026-10-10"]);
  });

  it.each([
    [
      "with another row after it",
      [row(DAY, 10_000, 60_000), row(DAY, 10_000, 60_000), row(DAY, -4_000, 56_000)],
    ],
    [
      "that a round trip would need twice",
      [row(DAY, 10_000, 60_000), row(DAY, -10_000, 50_000), row(DAY, 10_000, 60_000)],
    ],
  ])("isn't certain with the same row twice, %s", (_why, day) => {
    for (const order of everyOrder(day)) {
      expect(heldAt("2026-10-31", [before, ...order])).toEqual([50_000, "2026-10-10"]);
    }
  });

  it("ends where it began when money went in and out again, by the day before's balance", () => {
    // 500 to 600 to 500, or 600 to 500 to 600: the day's own rows can't say which.
    const day = [row(DAY, 10_000, 60_000), row(DAY, -10_000, 50_000)];

    expect(heldAt("2026-10-31", [before, ...day])).toEqual([50_000, DAY]);
    expect(heldAt("2026-10-31", [row("2026-10-10", 1_000, 60_000), ...day])).toEqual([
      60_000,
      DAY,
    ]);
  });

  it.each([
    ["a row is missing between two others", [row(DAY, 10_000, 60_000), row(DAY, 500, 90_500)]],
    [
      "a missing row leaves a round trip on its own",
      [row(DAY, 10_000, 60_000), row(DAY, 5_000, 95_000), row(DAY, -5_000, 90_000)],
    ],
    ["the bank gave one of its rows no balance", [row(DAY, 10_000, 60_000), row(DAY, -500, null)]],
    [
      "it's a round trip that doesn't meet the day before",
      [row(DAY, 10_000, 90_000), row(DAY, -10_000, 80_000)],
    ],
  ])("uses the newest earlier day that's certain, with that day's date, when %s", (_why, day) => {
    expect(heldAt("2026-10-31", [before, ...day])).toEqual([50_000, "2026-10-10"]);
    expect(heldAt("2026-10-31", day)).toBeNull();
  });

  it("doesn't settle a round trip by a balance from before a day that isn't certain", () => {
    const broken = [row("2026-10-12", 10_000, 60_000), row("2026-10-12", 500, 90_500)];
    const roundTrip = [row(DAY, 10_000, 60_000), row(DAY, -10_000, 50_000)];

    expect(heldAt("2026-10-31", [before, ...broken, ...roundTrip])).toEqual([
      50_000,
      "2026-10-10",
    ]);
  });

  it("is certain again from the next day that's one chain", () => {
    const broken = [row(DAY, 10_000, 60_000), row(DAY, 500, 90_500)];

    expect(heldAt("2026-10-31", [before, ...broken, row("2026-10-20", 500, 91_000)])).toEqual([
      91_000,
      "2026-10-20",
    ]);
  });
});
