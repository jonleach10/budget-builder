import { describe, expect, it } from "vitest";
import { tableCsv } from "./backupCsv";
import type { BackupRow } from "./backupFormat";

/** A synthetic stored row, with every column the table has. */
const ROW: BackupRow = {
  id: "row-1",
  user_id: "user-1",
  account_id: "acct-1",
  fingerprint: "v1:abc",
  posted_on: "2026-10-01",
  purchased_on: null,
  amount_minor: -1250,
  currency: "USD",
  description: "SYNTHETIC SHOP",
  purpose: null,
  original_amount_minor: -1100,
  original_currency: "EUR",
  original_rate: "1.1364",
  bank_type: null,
  bank_category: null,
  ppd_id: null,
  ordering_party_id: null,
  transfer_number: null,
  balance_minor: 5,
  base_amount_minor: -1250,
  base_currency: "USD",
  base_rate: "1",
  type: "spending",
  category_id: "cat-1",
  category_source: "manual",
  suggested_category_id: null,
  note: "Weekly shop",
  hidden: true,
  possible_duplicate: false,
  transfer_pair_id: null,
  created_at: "2026-10-02T03:04:05.123456+00:00",
  trip_id: null,
  trip_category_id: null,
};

const BYTE_ORDER_MARK = "\uFEFF";

function lines(csv: string): string[] {
  return csv.replace(BYTE_ORDER_MARK, "").split("\r\n");
}

/** The cell under a heading, for a row with no commas or quotes in it. */
function cell(row: BackupRow, heading: string): string {
  const [headings, values] = lines(tableCsv("transactions", [row]));
  return values.split(",")[headings.split(",").indexOf(heading)];
}

describe("tableCsv", () => {
  it("writes each row under its headings, with every amount as a decimal beside its currency", () => {
    expect(lines(tableCsv("transactions", [ROW]))).toEqual([
      "id,user_id,account_id,fingerprint,posted_on,purchased_on,amount,currency," +
        "description,purpose,original_amount,original_currency,original_rate," +
        "bank_type,bank_category,ppd_id,ordering_party_id,transfer_number," +
        "balance,balance_currency,base_amount,base_currency,base_rate,type," +
        "category_id,category_source,suggested_category_id,note,hidden," +
        "possible_duplicate,transfer_pair_id,created_at,trip_id,trip_category_id",
      "row-1,user-1,acct-1,v1:abc,2026-10-01,,-12.50,USD," +
        "SYNTHETIC SHOP,,-11.00,EUR,1.1364," +
        ",,,,," +
        "0.05,USD,-12.50,USD,1,spending," +
        "cat-1,manual,,Weekly shop,true," +
        "false,,2026-10-02T03:04:05.123456+00:00,,",
    ]);
  });

  it("writes the headings for a table with no rows", () => {
    // The writer ends a file that has only headings with a line break.
    expect(lines(tableCsv("categories", []))).toEqual(["id,user_id,name,position", ""]);
  });

  it("starts with a byte order mark, so Excel reads umlauts and the euro sign", () => {
    expect(tableCsv("categories", []).startsWith(BYTE_ORDER_MARK)).toBe(true);
  });

  it.each([
    [9007199254740991, "USD", "90071992547409.91"],
    [-9007199254740991, "EUR", "-90071992547409.91"],
    [0, "USD", "0.00"],
    [-5, "USD", "-0.05"],
    [1234, "JPY", "1234"],
    [1234, "KWD", "1.234"],
  ])("writes %i minor units of %s as %s, with no digit lost", (minor, currency, text) => {
    expect(cell({ ...ROW, amount_minor: minor, currency }, "amount")).toBe(text);
  });

  it("leaves an amount that isn't there blank, and its currency too", () => {
    const row = {
      ...ROW,
      original_amount_minor: null,
      original_currency: null,
      balance_minor: null,
    };

    for (const heading of [
      "original_amount",
      "original_currency",
      "balance",
      "balance_currency",
    ]) {
      expect(cell(row, heading)).toBe("");
    }
  });

  it.each([
    ["=1+1"],
    ["+49 SYNTHETIC"],
    ["-SYNTHETIC"],
    ["-1+1"],
    ["@SUM(A1)"],
    ["\t=1+1"],
    [" =1+1"],
    ["\uFF1D1+1"],
  ])("makes %j safe, so a spreadsheet reads it as text", (note) => {
    const csv = tableCsv("transactions", [{ ...ROW, note }]);

    expect(csv).toContain(`"'${note}"`);
  });

  it.each([["\r=1+1"], ["\n=1+1"]])("makes %j safe too", (note) => {
    expect(tableCsv("transactions", [{ ...ROW, note }])).toContain(`"'${note}"`);
  });

  it("leaves ordinary text alone, and quotes what a CSV needs quoted", () => {
    const csv = tableCsv("transactions", [
      { ...ROW, description: 'SHOP "A", B=C', note: "M\u00FCnchen \u20AC5" },
    ]);

    expect(csv).toContain('"SHOP ""A"", B=C"');
    expect(csv).toContain(",M\u00FCnchen \u20AC5,");
  });
});
