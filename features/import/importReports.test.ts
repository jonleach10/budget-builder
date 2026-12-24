import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeReporter } from "@/features/monitoring/__fixtures__/fakeReporter";
import type { Countries } from "@/features/settings/countries";
import {
  accounts,
  chaseBankFileName,
  chaseCardFileName,
  commerzbankFileName,
  loadFixture,
} from "./__fixtures__/load";
import { fakeImportClient, type FakeImportData } from "./__fixtures__/fakeImportClient";
import { importStatements, type StatementFile } from "./importStatements";

/**
 * What an import reports: a failure that means something broke, once, by a fixed
 * code, and nothing of the statement. The message on screen is
 * importStatements.test.ts's to check.
 */

const ACCOUNT_ROWS = accounts.map((account) => ({
  id: account.id,
  last_four: account.lastFour,
  format: account.format,
  currency: account.currency,
}));

/** Text of the statements, the made-up database error or a file's name. */
const PRIVATE = [
  "SYNTHETIC",
  "EXAMPLE MARKET",
  "SECRET",
  chaseBankFileName,
  chaseCardFileName,
  commerzbankFileName,
  "Chase",
  "1111",
];

function csv(name: string, text = loadFixture(name)): StatementFile {
  return new File([text], name);
}

const rates = (async () =>
  Response.json(
    ["2026-10-07", "2026-10-08", "2026-10-09", "2026-10-12", "2026-10-15"].map((date) => ({
      date,
      base: "EUR",
      quote: "USD",
      rate: 1.08,
    })),
  )) as typeof globalThis.fetch;

type Setup = {
  data?: FakeImportData;
  fetch?: typeof globalThis.fetch;
  today?: string;
  countries?: Countries;
};

async function reportsOf(files: readonly StatementFile[], setup: Setup = {}) {
  const { data, fetch = rates, today = "2026-10-31", countries = "us-and-germany" } = setup;
  const { client } = fakeImportClient({ accounts: ACCOUNT_ROWS, ...data });
  const { report, reported } = fakeReporter();
  const result = await importStatements({ files, client, fetch, report, today, countries });
  return { result, reported };
}

function expectNothingPrivate(failure: unknown): void {
  const { name, message, stack } = failure as Error;
  // The first line of a stack is the message. The rest are this repo's paths.
  const text = [name, message, stack?.split("\n")[0], JSON.stringify(failure)].join("\n");
  for (const value of PRIVATE) expect(text, value).not.toContain(value);
}

afterEach(() => {
  vi.useRealTimers();
});

describe("an import that breaks", () => {
  it.each([
    ["the accounts", { failingTable: "accounts" }, "ReadRowsError", "read-accounts"],
    ["the saved rates", { failingTable: "fx_rates" }, "ReadRowsError", "read-rates"],
    ["the rules", { failingTable: "rules" }, "ReadRowsError", "read-rules"],
    ["the categories", { failingTable: "categories" }, "ReadRowsError", "read-categories"],
    ["the rows near the upload's dates", { failingTable: "transactions" }, "ReadRowsError", "read-nearby-rows"],
    [
      "the write",
      { rpcReply: { data: null, error: { message: "SYNTHETIC SECRET ROW TEXT" } } },
      "DatabaseError",
      "import-transactions",
    ],
    ["the write, with no reply", { rpcReply: { data: null, error: null } }, "DatabaseError", "import-transactions"],
  ] as const)("is reported once, by name, when it's %s", async (_what, data, name, code) => {
    const { result, reported } = await reportsOf([csv(commerzbankFileName)], { data });

    expect(result.ok).toBe(false);
    expect(reported).toHaveLength(1);
    expect(reported[0]).toMatchObject({ name, code });
    expectNothingPrivate(reported[0]);
  });

  it.each([
    ["answers with an error", async () => new Response("SECRET", { status: 500 }), "request-failed"],
    ["can't be reached", async () => Promise.reject(new TypeError("SECRET")), "request-failed"],
    ["answers with text that isn't JSON", async () => new Response("SECRET"), "unexpected-response"],
  ])("is reported when the rate service %s", async (_what, fetch, reason) => {
    const { result, reported } = await reportsOf([csv(commerzbankFileName)], { fetch });

    expect(result.ok).toBe(false);
    expect(reported).toHaveLength(1);
    expect(reported[0]).toMatchObject({ name: "FxError", reason });
    expectNothingPrivate(reported[0]);
  });

  it("is reported when the rate service doesn't answer for 8 seconds", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    let asked: () => void = () => {};
    const started = new Promise<void>((resolve) => {
      asked = resolve;
    });
    const fetch: typeof globalThis.fetch = () => {
      asked();
      return new Promise(() => {});
    };

    const outcome = reportsOf([csv(commerzbankFileName)], { fetch });
    await started;
    await vi.advanceTimersByTimeAsync(8_000);

    const { reported } = await outcome;
    expect(reported).toHaveLength(1);
    expect(reported[0]).toMatchObject({ name: "FxError", reason: "request-failed" });
  });

  it("is reported when a file can't be read at all", async () => {
    const failure = new TypeError("x");
    const unreadable = { name: "a.csv", size: 10, text: () => Promise.reject(failure) };

    const { result, reported } = await reportsOf([unreadable]);

    expect(result.ok).toBe(false);
    expect(reported).toEqual([failure]);
  });
});

describe("an import that only needs the owner", () => {
  const noRows = `${loadFixture(commerzbankFileName).split("\n")[0]}\n`;

  it.each<[string, StatementFile[], Setup?]>([
    ["no files", []],
    ["too much to upload", [{ name: "large.csv", size: 1_400_000, text: async () => "" }]],
    ["a file that isn't a statement", [csv("statement.csv", "not,a,statement\n1,2,3\n")]],
    ["a German statement with US Only", [csv(commerzbankFileName)], { countries: "us-only" }],
    ["an account it doesn't know", [csv("Chase9999_Activity_20261031.csv", loadFixture(chaseBankFileName))]],
    ["an account of another format", [csv("Chase3333_Activity_20261031.csv", loadFixture(chaseBankFileName))]],
    ["a file with no rows", [csv(commerzbankFileName, noRows)]],
    [
      "a balance that doesn't add up",
      [csv(chaseBankFileName, loadFixture(chaseBankFileName).replace("3360.51", "3360.52"))],
    ],
    [
      "an amount it can't read",
      [csv(chaseCardFileName, loadFixture(chaseCardFileName).replace("-42.17", "SECRET"))],
    ],
    [
      "a row in another currency",
      [csv(commerzbankFileName, loadFixture(commerzbankFileName).replace("-3,5;EUR", "-3,5;USD"))],
    ],
    [
      "rows from two accounts",
      [
        csv(
          commerzbankFileName,
          loadFixture(commerzbankFileName).replace(
            "-3,5;EUR;DE00123456789012343333",
            "-3,5;EUR;DE00123456789012344444",
          ),
        ),
      ],
    ],
  ])("isn't reported for %s", async (_what, files, setup) => {
    const { result, reported } = await reportsOf(files, setup);

    expect(result.ok).toBe(false);
    expect(reported).toEqual([]);
  });

  // Reads run beside the files, but the first step to fail decides.
  it("isn't reported for a bad file, even when a read fails beside it", async () => {
    const { reported } = await reportsOf(
      [csv(chaseCardFileName), csv("statement.csv", "not,a,statement\n1,2,3\n")],
      { data: { failingTable: "rules" } },
    );

    expect(reported).toEqual([]);
  });
});

describe("an import that works", () => {
  it("reports nothing", async () => {
    const { result, reported } = await reportsOf([csv(chaseBankFileName), csv(commerzbankFileName)]);

    expect(result.ok).toBe(true);
    expect(reported).toEqual([]);
  });

  it("reports nothing when a read it didn't need fails", async () => {
    // Every row waits for its date, so none has to be classified.
    const { result, reported } = await reportsOf([csv(chaseCardFileName)], {
      data: { failingTable: "rules" },
      today: "2020-01-01",
    });

    expect(result.ok).toBe(true);
    expect(reported).toEqual([]);
  });
});
