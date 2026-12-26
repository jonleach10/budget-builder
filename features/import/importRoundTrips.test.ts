import { describe, expect, it } from "vitest";
import { addDays } from "@/features/fx/dates";
import { ignoreReports } from "@/features/monitoring/__fixtures__/fakeReporter";
import type { Countries } from "@/features/settings/countries";
import {
  accounts,
  chaseBankFileName,
  chaseCardFileName,
  commerzbankFileName,
  loadFixture,
} from "./__fixtures__/load";
import {
  fakeImportClient,
  type FakeImportData,
} from "./__fixtures__/fakeImportClient";
import { roundTripNetwork } from "./__fixtures__/roundTrips";
import { importStatements } from "./importStatements";

const TODAY = "2026-10-31";

const ACCOUNT_ROWS = accounts.map((account) => ({
  id: account.id,
  last_four: account.lastFour,
  format: account.format,
  currency: account.currency,
}));

/** Every day the Commerzbank fixture's rate range covers, each with a rate. */
function everyRateSaved() {
  const rows = [];
  for (let date = "2026-09-24"; date <= "2026-10-15"; date = addDays(date, 1)) {
    rows.push({ rate_date: date, base: "EUR", quote: "USD", rate: "1.08" });
  }
  return rows;
}

/** Confirmed rows, enough to need more than one page. */
function confirmedRows(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    id: `confirmed-${String(index).padStart(5, "0")}`,
    account_id: "bank-1",
    fingerprint: `v1:confirmed-${index}`,
    posted_on: "2024-01-01",
    amount_minor: -100,
    currency: "USD",
    purchased_on: null,
    description: `SYNTHETIC SHOP ${index}`,
    purpose: null,
    original_amount_minor: null,
    original_currency: null,
    original_rate: null,
    bank_type: null,
    bank_category: null,
    ppd_id: null,
    ordering_party_id: null,
    transfer_number: null,
    balance_minor: null,
    base_amount_minor: -100,
    base_currency: "USD",
    type: "spending",
    category_id: "category-1",
    category_source: "manual",
    suggested_category_id: null,
    note: null,
    hidden: false,
    possible_duplicate: false,
    transfer_pair_id: null,
  }));
}

async function roundTrips(
  fileNames: readonly string[],
  data: FakeImportData = {},
  countries: Countries = "us-and-germany",
) {
  const network = roundTripNetwork();
  const { client } = fakeImportClient({
    accounts: ACCOUNT_ROWS,
    ...data,
    network,
  });
  const fetch = (async () => {
    await network.request("rate service");
    return Response.json(
      ["2026-10-07", "2026-10-08", "2026-10-09", "2026-10-12", "2026-10-15"].map(
        (date) => ({ date, base: "EUR", quote: "USD", rate: 1.08 }),
      ),
    );
  }) as typeof globalThis.fetch;

  const result = await network.run(
    importStatements({
      files: fileNames.map((name) => new File([loadFixture(name)], name)),
      client,
      fetch,
      report: ignoreReports,
      today: TODAY,
      countries,
    }),
  );
  expect(result).toMatchObject({ ok: true });

  const byRound: string[][] = [];
  for (const { label, round } of network.log) {
    (byRound[round - 1] ??= []).push(label);
  }
  return { rounds: network.rounds(), total: network.log.length, byRound };
}

const ALL_FILES = [chaseBankFileName, chaseCardFileName, commerzbankFileName];

/** Read at the start, beside the accounts, because no file decides them. */
const FIRST_ROUND = [
  "rules",
  "categories",
  "transactions by category_source or type",
  "accounts",
];

/** Read once the files give the upload's dates. */
const NEARBY = "transactions by posted_on";
const SAVED_RATES = "fx_rates by base, quote, rate_date";

/**
 * Each test gives the requests that wait on each other, one round at a time.
 * The number of rounds is what a user waits through: about 40 ms each from a
 * laptop to a hosted database. Before these reads ran side by side, the four
 * cases took 5, 4, 3 and 4 rounds.
 */
describe("an import's round trips to the database and the rate service", () => {
  it("with US and Germany and rates to fetch", async () => {
    await expect(roundTrips(ALL_FILES)).resolves.toEqual({
      rounds: 4,
      total: 8,
      byRound: [
        FIRST_ROUND,
        [SAVED_RATES, NEARBY],
        ["rate service"],
        ["import_transactions"],
      ],
    });
  });

  it("with US and Germany and every rate saved", async () => {
    await expect(
      roundTrips(ALL_FILES, { fx_rates: everyRateSaved() }),
    ).resolves.toEqual({
      rounds: 3,
      total: 7,
      byRound: [FIRST_ROUND, [SAVED_RATES, NEARBY], ["import_transactions"]],
    });
  });

  it("with US Only, which reads no rates", async () => {
    await expect(
      roundTrips([chaseBankFileName, chaseCardFileName], {}, "us-only"),
    ).resolves.toEqual({
      rounds: 3,
      total: 6,
      byRound: [FIRST_ROUND, [NEARBY], ["import_transactions"]],
    });
  });

  it("with US Only and two pages of confirmed rows", async () => {
    await expect(
      roundTrips(
        [chaseBankFileName, chaseCardFileName],
        { transactions: confirmedRows(1500) },
        "us-only",
      ),
    ).resolves.toEqual({
      rounds: 3,
      total: 7,
      byRound: [
        FIRST_ROUND,
        ["transactions by category_source or type from 1000", NEARBY],
        ["import_transactions"],
      ],
    });
  });
});
