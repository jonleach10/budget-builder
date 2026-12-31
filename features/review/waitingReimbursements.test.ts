import { describe, expect, it } from "vitest";
import type { StoredTransaction } from "@/features/import/storedTransactions";
import type { NamedLink } from "@/features/reimbursements/readLinks";
import { buildReviewInbox, reviewSourceFromAllRows } from "./reviewInbox";

/** Which reimbursements Review lists, from the stored rows and links. */

const ACCOUNTS = [
  { id: "acc-us", name: "Joint Checking", country: "US" as const },
  { id: "acc-de", name: "Girokonto", country: "DE" as const },
];

function row(id: string, minor: number, extra: Partial<StoredTransaction> = {}): StoredTransaction {
  return {
    id,
    accountId: "acc-us",
    fingerprint: `fingerprint-${id}`,
    postedOn: "2026-10-12",
    amount: { minor, currency: "USD" },
    base: { minor, currency: "USD" },
    description: `SAMPLE ${id.toUpperCase()}`,
    type: "reimbursement",
    categoryId: null,
    categorySource: null,
    suggestedCategoryId: null,
    note: null,
    hidden: false,
    possibleDuplicate: false,
    transferPairId: null,
    ...extra,
  };
}

function link(moneyIn: StoredTransaction, payment: StoredTransaction, minor: number): NamedLink {
  const named = ({ type, hidden, amount, base, postedOn, accountId, description, note }: StoredTransaction) => ({
    type,
    hidden,
    amount,
    base,
    baseRate: "1",
    postedOn,
    accountId,
    description,
    note,
  });
  return {
    reimbursementId: moneyIn.id,
    paymentId: payment.id,
    amountMinor: minor,
    countedMinor: minor,
    reimbursement: named(moneyIn),
    payment: named(payment),
  };
}

function inbox(rows: readonly StoredTransaction[], links: readonly NamedLink[] = []) {
  return buildReviewInbox(
    reviewSourceFromAllRows({
      rows,
      links,
      accounts: ACCOUNTS,
      pairingAccounts: ACCOUNTS.map(({ id }) => ({ id, format: "chase-bank" as const })),
      categories: [{ id: "cat-dining", name: "Dining", position: 0 }],
      thisMonth: "2026-11",
    }),
  );
}

const friend = row("friend", 10000);
const dinner = row("dinner", -20000, { type: "spending", categoryId: "cat-dining" });
const waitingIds = (...args: Parameters<typeof inbox>) =>
  inbox(...args).waiting.rows.map(({ id }) => id);

describe("the reimbursements Review lists", () => {
  it("are the ones with no payment, newest first, with their USD amounts added up", () => {
    const old = row("old", 2000, { postedOn: "2025-12-01" });
    const euros = row("euros", 5000, {
      accountId: "acc-de",
      postedOn: "2026-10-20",
      amount: { minor: 5000, currency: "EUR" },
      base: { minor: 5400, currency: "USD" },
    });
    const { waiting } = inbox([old, friend, euros, dinner]);

    expect(waiting.rows.map(({ id, date }) => [id, date])).toEqual([
      ["euros", "Oct 20"],
      ["friend", "Oct 12"],
      ["old", "Dec 1, 2025"],
    ]);
    expect(waiting.total).toBe("$174.00");
  });

  it("leave out a linked one, even with money left over", () => {
    expect(waitingIds([friend, dinner], [link(friend, dinner, 4000)])).toEqual([]);
  });

  it.each<[string, Partial<StoredTransaction>]>([
    ["is hidden", { hidden: true }],
    ["is Personal now", { type: "personal", categoryId: null }],
  ])("have one again once its payment %s", (_name, change) => {
    const payment = { ...dinner, ...change };

    expect(waitingIds([friend, payment], [link(friend, payment, 10000)])).toEqual(["friend"]);
  });

  it.each<[string, Partial<StoredTransaction>]>([
    ["a hidden one", { hidden: true }],
    ["money in with another type", { type: "income" }],
  ])("leave out %s", (_name, change) => {
    expect(waitingIds([{ ...friend, ...change }])).toEqual([]);
  });
});

describe("an inbox with only waiting reimbursements", () => {
  it("isn't empty, and has nothing left to review", () => {
    expect(inbox([friend])).toMatchObject({
      left: 0,
      subtitle: "Nothing left to review.",
      empty: null,
    });
  });

  it("is done once the last one has its payment", () => {
    const { empty, waiting } = inbox([friend, dinner], [link(friend, dinner, 10000)]);

    expect(empty?.kind).toBe("done");
    expect(waiting).toEqual({ rows: [], total: null });
  });
});

it("says what a payment still in review was paid back, so Edit Row can warn", () => {
  const open = { ...dinner, categoryId: null };
  const { groups, left } = inbox([friend, open], [link(friend, open, 10000)]);

  expect(left).toBe(1);
  expect(groups[0].rows[0].links).toMatchObject({ kind: "payment", counted: "$100.00" });
});
