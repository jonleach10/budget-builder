import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { pairTransfers } from "@/features/categorize/pairTransfers";
import { merchantKey } from "@/features/categorize/pastCategories";
import { passThroughHash } from "@/features/import/__fixtures__/load";
import { parseStatement } from "@/features/import/parseStatement";
import { REDACTED } from "@/features/import/redact";
import type { Account, Transaction } from "@/features/import/types";
import {
  ACCOUNT_WITH_NO_ROWS,
  type DataSize,
  generateStatements,
  PERSONAL_CARD_MERCHANT,
  SANDBOX_ACCOUNTS,
  sandboxMonths,
  SORTED_CARD_MERCHANTS,
  US_ONLY_ACCOUNTS,
  US_ONLY_DATA,
} from "./generate.ts";

const TODAY = "2026-11-15";

const accounts: Account[] = SANDBOX_ACCOUNTS.map((account) => ({
  id: `account-${account.lastFour}`,
  lastFour: account.lastFour,
  format: account.format,
  currency: account.currency,
}));

async function parsedRows(
  today = TODAY,
  size?: DataSize,
): Promise<Transaction[]> {
  const statements = await Promise.all(
    generateStatements(today, { size }).map(({ name, text }) =>
      parseStatement({ fileName: name, text, accounts, hash: passThroughHash }),
    ),
  );
  return statements.flatMap(({ transactions }) => transactions);
}

const SIZES: readonly DataSize[] = ["default", "small", "medium", "large"];

function allText(size?: DataSize): string {
  return generateStatements(TODAY, { size })
    .map((file) => file.text)
    .join("\n");
}

function monthsOf(rows: readonly Transaction[]): string[] {
  return [...new Set(rows.map(({ postedOn }) => postedOn.slice(0, 7)))].sort();
}

function digestOf(files: unknown): string {
  return createHash("sha256").update(JSON.stringify(files)).digest("hex");
}

// First taken from the generator before it had sizes, then again when #158 added
// the sorted card rows, and when #159 added the Personal and No Merchant card
// rows. The sandbox's flows and screenshots rely on this output, so a change here
// must be on purpose.
const DEFAULT_DIGESTS: Record<string, string> = {
  "2026-11-03":
    "a3cc00fc28a551b3fd9d1f833e3f0a94e4de7a04cd35b43e9f809bb5faa86d51",
  "2026-11-15":
    "289250bd2179ddebc7bf59867c8c57713532f57b571b7d008c3a3cb4f72fc388",
  "2027-02-15":
    "274823d7ea6fb93273bddef8291f0c9dc1bcda25f5b583f220e15ad3eb400aaf",
};

describe("generateStatements at the default size", () => {
  it.each(Object.entries(DEFAULT_DIGESTS))(
    "gives exactly the files the flows rely on, on %s",
    (today, digest) => {
      expect(digestOf(generateStatements(today))).toBe(digest);
      expect(digestOf(generateStatements(today, { size: "default" }))).toBe(
        digest,
      );
    },
  );

  it("covers the same five months as before sizes", () => {
    expect(sandboxMonths(TODAY)).toEqual([
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
    ]);
  });
});

describe("generateStatements at a set size", () => {
  // About the owner's real row count, then 5 and 15 times it.
  it.each([
    ["small", 1_600],
    ["medium", 8_000],
    ["large", 24_000],
  ] as const)("at %s, gives about %i rows", async (size, target) => {
    const { length } = await parsedRows(TODAY, size);

    expect(length).toBeGreaterThanOrEqual(target * 0.9);
    expect(length).toBeLessThanOrEqual(target * 1.1);
  });

  it.each(SIZES)("at %s, spreads rows across every account in both currencies", async (size) => {
    const rows = await parsedRows(TODAY, size);

    expect(new Set(rows.map(({ accountId }) => accountId))).toEqual(
      new Set(accounts.map(({ id }) => id)),
    );
    expect(new Set(rows.map(({ amount }) => amount.currency))).toEqual(
      new Set(["USD", "EUR"]),
    );
  });

  it.each(SIZES)("at %s, lists every month that has rows", async (size) => {
    const listed = sandboxMonths(TODAY, { size });

    // The second month listed is the empty one.
    expect(monthsOf(await parsedRows(TODAY, size))).toEqual(
      listed.filter((_, index) => index !== 1),
    );
  });

  it.each(SIZES)("at %s, gives the same files for the same day", (size) => {
    expect(generateStatements(TODAY, { size })).toEqual(
      generateStatements(TODAY, { size }),
    );
  });

  it.each(SIZES)("at %s, uses only an IBAN that can't be a real account", (size) => {
    const ibans = allText(size).match(/\b[A-Z]{2}\d{2}(?: ?\d){10,}/g) ?? [];

    expect(ibans.length).toBeGreaterThan(0);
    expect(ibans.every((iban) => iban.startsWith("DE00"))).toBe(true);
  });
});

const usAccounts = accounts.filter(({ format }) => format !== "commerzbank");

async function usOnlyRows(today = TODAY, scale?: number): Promise<Transaction[]> {
  const statements = await Promise.all(
    generateStatements(today, { ...US_ONLY_DATA, scale }).map(({ name, text }) =>
      parseStatement({
        fileName: name,
        text,
        accounts: usAccounts,
        hash: passThroughHash,
      }),
    ),
  );
  return statements.flatMap(({ transactions }) => transactions);
}

describe("generateStatements for the US Only owner", () => {
  it("writes the Chase files alone, which the real parser accepts", async () => {
    const files = generateStatements(TODAY, US_ONLY_DATA);

    expect(files.map(({ name }) => name)).toEqual([
      "Chase1111_Activity_20261115.csv",
      "Chase4444_Activity_20261115.csv",
      "Chase2222_Activity_20261115.csv",
    ]);
    await expect(usOnlyRows()).resolves.not.toHaveLength(0);
  });

  it("has US accounts alone", () => {
    expect(US_ONLY_ACCOUNTS.map(({ country }) => country)).toEqual(["US", "US", "US"]);
  });

  it("covers 12 full months up to today's, with no empty month", async () => {
    const months = sandboxMonths(TODAY, US_ONLY_DATA);

    expect(months).toHaveLength(12);
    expect(months[0]).toBe("2025-12");
    expect(monthsOf(await usOnlyRows())).toEqual(months);
  });

  it("holds only USD rows, and keeps a Chase purchase with its original in EUR", async () => {
    const rows = await usOnlyRows();

    expect(new Set(rows.map(({ amount }) => amount.currency))).toEqual(new Set(["USD"]));
    expect(rows.some(({ original }) => original?.amount.currency === "EUR")).toBe(true);
  });

  it("leaves the default seed's files as they were", () => {
    expect(digestOf(generateStatements("2026-11-15"))).toBe(
      DEFAULT_DIGESTS["2026-11-15"],
    );
  });
});

describe("generateStatements at a benchmark scale", () => {
  async function scaledRows(scale: number): Promise<Transaction[]> {
    const statements = await Promise.all(
      generateStatements(TODAY, { scale }).map(({ name, text }) =>
        parseStatement({ fileName: name, text, accounts, hash: passThroughHash }),
      ),
    );
    return statements.flatMap(({ transactions }) => transactions);
  }

  it.each(Object.keys(DEFAULT_DIGESTS))("at scale 1, is the default seed exactly, on %s", (today) => {
    expect(digestOf(generateStatements(today, { scale: 1 }))).toBe(
      DEFAULT_DIGESTS[today],
    );
    expect(sandboxMonths(today, { scale: 1 })).toEqual(sandboxMonths(today));
  });

  it("at scale 10, gives about 10 times the default's rows, over more months", async () => {
    const base = (await parsedRows()).length;
    const scaled = await scaledRows(10);

    expect(scaled.length / base).toBeGreaterThanOrEqual(8);
    expect(scaled.length / base).toBeLessThanOrEqual(13);
    expect(sandboxMonths(TODAY, { scale: 10 }).length).toBeGreaterThan(
      sandboxMonths(TODAY).length,
    );
  });

  it("at scale 10, lists every month that has rows", async () => {
    const listed = sandboxMonths(TODAY, { scale: 10 });

    expect(monthsOf(await scaledRows(10))).toEqual(
      listed.filter((_, index) => index !== 1),
    );
  });

  it("refuses a scale below 1", () => {
    expect(() => generateStatements(TODAY, { scale: 0.5 })).toThrow(/scale/);
  });

  it("at scale 1, leaves the US Only owner's files as they were", () => {
    expect(generateStatements(TODAY, { ...US_ONLY_DATA, scale: 1 })).toEqual(
      generateStatements(TODAY, US_ONLY_DATA),
    );
  });

  it("at scale 10, gives the US Only owner about 10 times the rows, Chase only", async () => {
    const base = (await usOnlyRows()).length;
    const scaled = await usOnlyRows(TODAY, 10);

    // Each month's fixed rows don't grow with the scale, only the random ones.
    expect(scaled.length / base).toBeGreaterThanOrEqual(7);
    expect(scaled.length / base).toBeLessThanOrEqual(13);
    expect(new Set(scaled.map(({ amount }) => amount.currency))).toEqual(new Set(["USD"]));
    expect(monthsOf(scaled)).toEqual(sandboxMonths(TODAY, { ...US_ONLY_DATA, scale: 10 }));
  });
});

describe("generateStatements", () => {
  it("writes one file per account, which the real parser accepts", async () => {
    expect(generateStatements(TODAY)).toHaveLength(SANDBOX_ACCOUNTS.length);
    await expect(parsedRows()).resolves.not.toHaveLength(0);
  });

  it("writes no rows for the account with no rows", async () => {
    const withEmpty: Account[] = [
      ...accounts,
      {
        id: "account-empty",
        lastFour: ACCOUNT_WITH_NO_ROWS.lastFour,
        format: ACCOUNT_WITH_NO_ROWS.format,
        currency: ACCOUNT_WITH_NO_ROWS.currency,
      },
    ];
    const statements = await Promise.all(
      generateStatements(TODAY).map(({ name, text }) =>
        parseStatement({
          fileName: name,
          text,
          accounts: withEmpty,
          hash: passThroughHash,
        }),
      ),
    );

    expect(statements.map(({ accountId }) => accountId)).not.toContain(
      "account-empty",
    );
  });

  it("gives the same files for the same day", () => {
    expect(generateStatements(TODAY)).toEqual(generateStatements(TODAY));
  });

  it("gives about 470 rows", async () => {
    const { length } = await parsedRows();

    expect(length).toBeGreaterThanOrEqual(420);
    expect(length).toBeLessThanOrEqual(520);
  });

  it("covers five months, with the second one empty", async () => {
    expect(monthsOf(await parsedRows())).toEqual([
      "2026-07",
      "2026-09",
      "2026-10",
      "2026-11",
    ]);
  });

  it("holds no row after today", async () => {
    const dates = (await parsedRows("2026-11-03")).map(
      ({ postedOn }) => postedOn,
    );

    expect(dates.every((date) => date <= "2026-11-03")).toBe(true);
  });

  it("includes transfers the real pairing settles and leaves uncertain", async () => {
    const { pairs, uncertain } = pairTransfers(await parsedRows(), accounts);
    const evidence = pairs.map((pair) => pair.evidence);

    expect(evidence).toContain("transfer-number");
    expect(evidence).toContain("card-payment");
    expect(uncertain.map(({ reason }) => reason)).toContain("same-amount");
  });

  it("includes a card payment with two bank rows that could be its other side", async () => {
    const { uncertain } = pairTransfers(await parsedRows(), accounts);

    expect(
      uncertain.some(({ reason, rows }) => reason === "card-payment" && rows.length === 3),
    ).toBe(true);
  });

  it("includes a row the import treats as a possible duplicate", async () => {
    const rows = await parsedRows();

    expect(rows.some((row) => (row.repeatIndex ?? 0) > 0)).toBe(true);
  });

  it("includes a foreign purchase on each side of the Atlantic", async () => {
    const originals = (await parsedRows()).flatMap((row) =>
      row.original === undefined ? [] : [row.original.amount.currency],
    );

    expect(originals).toContain("EUR");
    expect(originals).toContain("USD");
  });

  it("includes rows the real redaction removes a number from", async () => {
    const rows = await parsedRows();
    const redacted = rows.filter(({ description, purpose }) =>
      `${description} ${purpose}`.includes(REDACTED),
    );

    expect(redacted.some(({ description }) => description === REDACTED)).toBe(
      true,
    );
    expect(redacted.some(({ description }) => description !== REDACTED)).toBe(
      true,
    );
  });

  it("includes a refund and a row with no description", async () => {
    const rows = await parsedRows();

    expect(rows.some(({ bankType }) => bankType === "Return")).toBe(true);
    expect(rows.some(({ description }) => description === "")).toBe(true);
  });

  it("includes text long enough to test wrapping", async () => {
    const longest = Math.max(
      ...(await parsedRows()).map(({ description }) => description.length),
    );

    expect(longest).toBeGreaterThanOrEqual(90);
  });

  it("uses only an IBAN that can't be a real account", () => {
    const text = generateStatements(TODAY)
      .map((file) => file.text)
      .join("\n");
    const ibans = text.match(/\b[A-Z]{2}\d{2}(?: ?\d){10,}/g) ?? [];

    expect(ibans.length).toBeGreaterThan(0);
    expect(ibans.every((iban) => iban.startsWith("DE00"))).toBe(true);
  });

  // The seed labels last month's newest SAMPLE GROCER row, and card merchants
  // are picked at random, so December 2026 once had none.
  it.each(["2026-11-15", "2027-01-15"])(
    "writes a SAMPLE GROCER row last month for the seed to label, on %s",
    async (today) => {
      const [lastMonth] = sandboxMonths(today).slice(-2);
      const grocer = (await parsedRows(today)).filter(
        ({ postedOn, description }) =>
          postedOn.startsWith(lastMonth) && description.startsWith("SAMPLE GROCER"),
      );

      expect(grocer).not.toHaveLength(0);
    },
  );

  // With the seed's rules, they give the card 9 categories in a month, so the
  // Account page has an Other, and exactly 7 in the first month, so it has none.
  it("writes the sorted card merchants each month, two of them from the second", async () => {
    const rows = await parsedRows();
    const sortedIn = (month: string) =>
      rows
        .filter(
          ({ postedOn, description }) =>
            postedOn.startsWith(month) &&
            SORTED_CARD_MERCHANTS.some(({ name }) => name === description),
        )
        .map(({ description }) => description);

    expect(sortedIn("2026-07")).toHaveLength(5);
    expect(sortedIn("2026-07")).not.toContain("SAMPLE CLINIC");
    expect(sortedIn("2026-07")).not.toContain("SAMPLE RENTERS COVER");
    expect(new Set(sortedIn("2026-09"))).toEqual(
      new Set(SORTED_CARD_MERCHANTS.map(({ name }) => name)),
    );
    expect(new Set(sortedIn("2026-10")).size).toBe(7);
  });

  // The rule for SAMPLE COFFEE puts it in Dining, so with Groceries' monthly row
  // the first month has exactly 7 categories however the random rows fall.
  it.each(["2026-11-15", "2027-01-15", "2027-06-15"])(
    "writes a SAMPLE COFFEE row in every month with rows, on %s",
    async (today) => {
      const rows = await parsedRows(today);
      const coffeeMonths = new Set(
        rows
          .filter(({ description }) => description.startsWith("SAMPLE COFFEE"))
          .map(({ postedOn }) => postedOn.slice(0, 7)),
      );

      expect([...coffeeMonths].sort()).toEqual(monthsOf(rows));
    },
  );

  // The seed's rule makes it Personal, so the Account page has a Personal total.
  it.each(["2026-11-15", "2027-01-15"])(
    "writes a %s card row for Personal in every month with rows",
    async (today) => {
      const rows = await parsedRows(today);
      const giftMonths = rows
        .filter(({ accountId, description }) =>
          accountId === "account-2222" && description === PERSONAL_CARD_MERCHANT,
        )
        .map(({ postedOn }) => postedOn.slice(0, 7));

      expect(giftMonths.sort()).toEqual(monthsOf(rows));
    },
  );

  // Its text is only a card number, so it has no merchant key, and the seed
  // decides it, so the Account page lists No Merchant among the card's merchants.
  it("writes a card row with no merchant key in every month with rows", async () => {
    const rows = await parsedRows();
    const noKey = rows.filter(
      (row) => row.accountId === "account-2222" && merchantKey(row) === undefined,
    );

    expect(noKey.every(({ description }) => description === REDACTED)).toBe(true);
    expect(noKey.map(({ postedOn }) => postedOn.slice(0, 7)).sort()).toEqual(
      monthsOf(rows),
    );
  });

  it("keeps working across a new year", async () => {
    expect(monthsOf(await parsedRows("2027-02-15"))).toEqual([
      "2026-10",
      "2026-12",
      "2027-01",
      "2027-02",
    ]);
  });
});
