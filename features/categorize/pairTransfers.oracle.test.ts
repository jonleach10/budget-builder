import { describe, expect, it } from "vitest";
import type { Transaction } from "@/features/import/types";
import {
  canBeOneTransfer,
  pairTransfers,
  type PairingAccount,
  type PairingResult,
  type RowId,
  type TransferEvidence,
  type TransferPair,
  type UncertainMatch,
  type UncertainReason,
} from "./pairTransfers";
import { hasText } from "./text";

/**
 * The pairing as it was before amounts were bucketed: every row against every
 * other, and links merged into groups one at a time. Kept word for word as the
 * oracle the faster version must match on any rows.
 */
function oldPairTransfers(
  rows: readonly Transaction[],
  accounts: readonly PairingAccount[],
): PairingResult {
  type OpenRow = Transaction & { format: string; day: number };
  type Link = [OpenRow, OpenRow];
  const MS_PER_DAY = 24 * 60 * 60 * 1000;

  const rowId = ({ accountId, fingerprint }: RowId): RowId => ({ accountId, fingerprint });
  const compareText = (a: string, b: string) => (a === b ? 0 : a < b ? -1 : 1);
  const compareRowIds = (a: RowId, b: RowId) =>
    compareText(a.accountId, b.accountId) || compareText(a.fingerprint, b.fingerprint);
  const isCardRow = (row: OpenRow) => row.format === "chase-card";
  const isWithinDays = (a: OpenRow, b: OpenRow, days: number) =>
    Math.abs(a.day - b.day) <= days;
  const isMoneyOut = (row: OpenRow) => row.amount.minor < 0;
  const toPair = (a: OpenRow, b: OpenRow, evidence: TransferEvidence): TransferPair => {
    const [moneyOut, moneyIn] = isMoneyOut(a) ? [a, b] : [b, a];
    return { evidence, moneyOut: rowId(moneyOut), moneyIn: rowId(moneyIn) };
  };
  const toUncertain = (group: readonly OpenRow[], reason: UncertainReason): UncertainMatch => ({
    reason,
    rows: group.map(rowId).sort(compareRowIds),
  });

  const formats = new Map(accounts.map(({ id, format }) => [id, format]));
  const open: OpenRow[] = rows.flatMap((row) => {
    const format = formats.get(row.accountId);
    if (format === undefined || row.amount.minor === 0) return [];
    const openRow = { ...row, format, day: Date.parse(row.postedOn) / MS_PER_DAY };
    return isCardRow(openRow) && row.bankType !== "Payment" ? [] : [openRow];
  });

  function linksBetween(
    from: readonly OpenRow[],
    others: readonly OpenRow[],
    isCandidate: (row: OpenRow, other: OpenRow) => boolean,
  ): Link[] {
    return from.flatMap((row) =>
      others.filter((other) => isCandidate(row, other)).map((other): Link => [row, other]),
    );
  }
  const sharesRow = (a: Link, b: Link) => a.some((row) => b.includes(row));
  function linkGroups(links: readonly Link[]): Link[][] {
    let groups: Link[][] = [];
    for (const link of links) {
      const touching = groups.filter((group) => group.some((other) => sharesRow(other, link)));
      const others = groups.filter((group) => !touching.includes(group));
      groups = [...others, [...touching.flat(), link]];
    }
    return groups;
  }
  const rowsIn = (links: readonly Link[]) => new Set(links.flat());

  const result: PairingResult = { pairs: [], uncertain: [], unpairedCardPayments: [] };

  const numbered = new Map<string, OpenRow[]>();
  for (const row of open) {
    if (!hasText(row.transferNumber)) continue;
    numbered.set(row.transferNumber as string, [
      ...(numbered.get(row.transferNumber as string) ?? []),
      row,
    ]);
  }
  for (const group of numbered.values()) {
    if (group.length < 2) continue;
    const [a, b] = group;
    if (group.length === 2 && canBeOneTransfer(a, b)) {
      result.pairs.push(toPair(a, b, "transfer-number"));
    } else {
      result.uncertain.push(toUncertain(group, "transfer-number"));
    }
  }

  const unnumbered = open.filter((row) => !hasText(row.transferNumber));
  const cardPayments = unnumbered.filter(isCardRow);
  const bankRows = unnumbered.filter((row) => !isCardRow(row));
  const cardLinks = linksBetween(
    cardPayments,
    bankRows,
    (payment, bankRow) => canBeOneTransfer(payment, bankRow) && isWithinDays(payment, bankRow, 5),
  );
  for (const group of linkGroups(cardLinks)) {
    if (group.length === 1) result.pairs.push(toPair(...group[0], "card-payment"));
    else result.uncertain.push(toUncertain([...rowsIn(group)], "card-payment"));
  }
  const judgedByCard = rowsIn(cardLinks);
  result.unpairedCardPayments = cardPayments.filter((row) => !judgedByCard.has(row)).map(rowId);

  const left = bankRows.filter((row) => !judgedByCard.has(row));
  const sameLinks = linksBetween(
    left.filter(isMoneyOut),
    left.filter((row) => !isMoneyOut(row)),
    (out, back) => canBeOneTransfer(out, back) && isWithinDays(out, back, 3),
  );
  for (const group of linkGroups(sameLinks)) {
    result.uncertain.push(toUncertain([...rowsIn(group)], "same-amount"));
  }

  const firstRow = (match: UncertainMatch) => match.rows[0];
  return {
    pairs: [...result.pairs].sort((a, b) => compareRowIds(a.moneyOut, b.moneyOut)),
    uncertain: [...result.uncertain].sort((a, b) => compareRowIds(firstRow(a), firstRow(b))),
    unpairedCardPayments: [...result.unpairedCardPayments].sort(compareRowIds),
  };
}

/** A small seeded generator, so a failing case can be run again from its seed. */
function randomFrom(seed: number) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    pick: <T,>(items: readonly T[]): T => items[Math.floor(next() * items.length)],
  };
}

const ACCOUNTS: PairingAccount[] = [
  { id: "checking", format: "chase-bank" },
  { id: "savings", format: "chase-bank" },
  { id: "card", format: "chase-card" },
  { id: "card-2", format: "chase-card" },
  { id: "giro", format: "commerzbank" },
  { id: "nest-egg", format: "commerzbank" },
];

/**
 * Rows crowded onto a few amounts, days and accounts, so look-alikes, chains
 * of links and every kind of evidence come up often. Some rows share an
 * identity, as two files in one upload can.
 */
function randomRows(seed: number, count: number): Transaction[] {
  const random = randomFrom(seed);
  const amounts = [0, 1500, 4999, 5000, 12000, 50000];
  const days = Array.from({ length: 14 }, (_, day) => `2026-10-${String(day + 1).padStart(2, "0")}`);
  const dates = [...days, "2026-11-03", "2025-12-30", "not a date"];
  const rows: Transaction[] = [];
  for (let index = 0; index < count; index += 1) {
    const accountId = random.pick([...ACCOUNTS.map(({ id }) => id), "unlisted"]);
    const sign = random.next() < 0.5 ? -1 : 1;
    const reuse = rows.length > 0 && random.next() < 0.05;
    const fingerprint = reuse
      ? random.pick(rows).fingerprint
      : `fingerprint-${seed}-${index}`;
    rows.push({
      accountId,
      fingerprint,
      postedOn: random.pick(dates),
      amount: {
        minor: sign * random.pick(amounts),
        currency: random.next() < 0.8 ? "USD" : "EUR",
      },
      description: "SYNTHETIC TRANSFER",
      ...(random.next() < 0.6 ? { bankType: random.pick(["Payment", "Sale", "Return"]) } : {}),
      ...(random.next() < 0.15
        ? { transferNumber: random.pick(["T1", "T2", "T3", " ", "T4"]) }
        : {}),
    });
  }
  return rows;
}

describe("pairTransfers against the pairing it replaced", () => {
  it.each(Array.from({ length: 300 }, (_, seed) => seed + 1))(
    "gives the same result for random rows, seed %i",
    (seed) => {
      const rows = randomRows(seed, 5 + (seed % 60));

      expect(pairTransfers(rows, ACCOUNTS)).toStrictEqual(oldPairTransfers(rows, ACCOUNTS));
    },
  );

  it("gives the same result for a few hundred crowded rows", () => {
    for (const seed of [1001, 1002, 1003, 1004, 1005]) {
      const rows = randomRows(seed, 400);

      expect(pairTransfers(rows, ACCOUNTS)).toStrictEqual(oldPairTransfers(rows, ACCOUNTS));
    }
  });

  it("finds every kind of result in the random rows, so the check means something", () => {
    const results = Array.from({ length: 300 }, (_, seed) =>
      pairTransfers(randomRows(seed + 1, 5 + ((seed + 1) % 60)), ACCOUNTS),
    );
    const evidence = new Set(results.flatMap(({ pairs }) => pairs.map((pair) => pair.evidence)));
    const reasons = new Set(
      results.flatMap(({ uncertain }) => uncertain.map((match) => match.reason)),
    );

    expect([...evidence].sort()).toEqual(["card-payment", "transfer-number"]);
    expect([...reasons].sort()).toEqual(["card-payment", "same-amount", "transfer-number"]);
    expect(results.some(({ unpairedCardPayments }) => unpairedCardPayments.length > 0)).toBe(
      true,
    );
  });
});
