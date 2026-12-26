import type { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { findRate } from "@/features/fx/findRate";
import { importStatements } from "@/features/import/importStatements";
import { ignoreReports } from "@/features/monitoring/__fixtures__/fakeReporter";
import { databaseClient } from "../supabase/tests/databaseClient";
import { createTestDatabase, OWNER, runAs, withMfa } from "../supabase/tests/harness";
import { fakeRates } from "./fakeRates.ts";
import { generateStatements } from "./generate.ts";
import { RATES_SETTING, startRatesStandIn, type RatesStandIn } from "./ratesStandIn.ts";
import { type WeirdStatement, weirdStatements } from "./weird.ts";
import { applyWeirdRows } from "./weirdRows.ts";

/**
 * A hand import in the sandbox, as the app server makes it there: the real
 * import, with the global fetch, and FX_RATES_URL set to the running stand-in.
 */

const TODAY = "2026-11-15";
const LEAP_DAY = "2024-02-29";

/** The days missing-rate deletes, for TODAY: a week before the 1st, and the 1st. */
const DELETED_FROM = "2026-10-25";
const DELETED_TO = "2026-11-01";

const MORE_ACCOUNTS = `
  insert into public.accounts (user_id, name, last_four, format, currency, country, is_savings) values
    ('${OWNER.id}', 'Sandbox Savings', '4444', 'chase-bank', 'USD', 'US', true),
    ('${OWNER.id}', 'Sandbox Card', '2222', 'chase-card', 'USD', 'US', false),
    ('${OWNER.id}', 'Sandbox Girokonto', '3333', 'commerzbank', 'EUR', 'DE', false)
`;

function filesFor(texts: readonly { name: string; text: string }[]): File[] {
  return texts.map(({ name, text }) => new File([text], name));
}

async function seededDatabase(): Promise<PGlite> {
  const seededDb = await createTestDatabase();
  await seededDb.exec(MORE_ACCOUNTS);
  const seed = await importStatements({
    files: filesFor(generateStatements(TODAY)),
    client: databaseClient(seededDb),
    fetch: fakeRates,
    report: ignoreReports,
    today: TODAY,
  });
  expect(seed.ok).toBe(true);
  return seededDb;
}

async function savedRates(db: PGlite): Promise<Record<string, string>> {
  const rows = await runAs(db, withMfa(OWNER), async (tx) => {
    const { rows: found } = await tx.query<{ rate_date: string; rate: string }>(
      `select rate_date::text, rate from public.fx_rates
       where base = 'EUR' and quote = 'USD'`,
    );
    return found;
  });
  return Object.fromEntries(rows.map(({ rate_date, rate }) => [rate_date, rate]));
}

function datesBetween(rates: Record<string, string>, from: string, to: string): string[] {
  return Object.keys(rates)
    .filter((date) => date >= from && date <= to)
    .sort();
}

type StoredRow = { posted_on: string; base_amount_minor: number; base_rate: string };

async function germanRowsOn(db: PGlite, date: string): Promise<StoredRow[]> {
  return runAs(db, withMfa(OWNER), async (tx) => {
    const { rows } = await tx.query<StoredRow>(
      `select row.posted_on::text, row.base_amount_minor::int, row.base_rate
       from public.transactions as row
       join public.accounts as account on account.id = row.account_id
       where account.last_four = '3333' and row.posted_on = $1`,
      [date],
    );
    return rows;
  });
}

let standIn: RatesStandIn;
let db: PGlite;
let requested: string[];

/** The global fetch, kept to loopback: any other address fails the import. */
const loopbackOnly: typeof fetch = async (input, init) => {
  const url = String(input);
  requested.push(url);
  if (new URL(url).hostname !== "127.0.0.1") {
    throw new Error("The import asked a rates service off this machine.");
  }
  return globalThis.fetch(input, init);
};

async function importByHand(names: readonly WeirdStatement[]) {
  return importStatements({
    files: filesFor(weirdStatements(TODAY, names)),
    client: databaseClient(db),
    fetch: loopbackOnly,
    report: ignoreReports,
    today: TODAY,
  });
}

/** Seeded once for the file. Each test gets a copy, the same as seeding again. */
let seeded: Promise<PGlite> | undefined;

beforeAll(async () => {
  standIn = await startRatesStandIn();
});

afterAll(async () => {
  await standIn.close();
});

beforeEach(async () => {
  seeded ??= seededDatabase();
  // `clone` is typed as the interface, but it makes a PGlite like the original.
  db = (await (await seeded).clone()) as PGlite;
  requested = [];
  vi.stubEnv(RATES_SETTING, standIn.url);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("a hand import in the sandbox", () => {
  it("gets the leap-day statement's rates from the stand-in, and sends nothing to the real service", async () => {
    const result = await importByHand(["leap-day"]);

    expect(result.ok).toBe(true);
    expect(requested.length).toBeGreaterThan(0);
    for (const url of requested) {
      expect(url.startsWith(`${standIn.url}?`)).toBe(true);
      expect(url).not.toMatch(/frankfurter/);
    }
    expect((await savedRates(db))[LEAP_DAY]).toBe("1.08");
    // €12.90 at 1.08 is $13.932, where a real ECB rate would give another amount.
    expect(await germanRowsOn(db, LEAP_DAY)).toEqual([
      { posted_on: LEAP_DAY, base_amount_minor: -1393, base_rate: "1.08" },
    ]);
  });

  it("agrees with the seed: a German row dated in the seeded months gets the same rate", async () => {
    const rates = await savedRates(db);

    expect(new Set(Object.values(rates))).toEqual(new Set(["1.08"]));
  });

  it("leaves out the rates missing-rate deleted when its own dates don't need them", async () => {
    await applyWeirdRows(databaseClient(db), TODAY, ["missing-rate"]);
    expect(datesBetween(await savedRates(db), DELETED_FROM, DELETED_TO)).toEqual([]);

    const result = await importByHand(["leap-day", "fresh"]);

    expect(result.ok).toBe(true);
    expect(requested.length).toBeGreaterThan(0);
    const rates = await savedRates(db);
    expect(datesBetween(rates, DELETED_FROM, DELETED_TO)).toEqual([]);
    expect(findRate(rates, DELETED_TO)).toBeUndefined();
  });

  it("brings back the weekdays an import's own dates need, at the stand-in's rate", async () => {
    await applyWeirdRows(databaseClient(db), TODAY, ["missing-rate"]);

    const result = await importByHand(["rows-today"]);

    expect(result.ok).toBe(true);
    const rates = await savedRates(db);
    expect(datesBetween(rates, DELETED_FROM, DELETED_TO)).toEqual([
      "2026-10-26",
      "2026-10-27",
      "2026-10-28",
      "2026-10-29",
      "2026-10-30",
    ]);
    expect(findRate(rates, DELETED_TO)).toBe("1.08");
  });
});
