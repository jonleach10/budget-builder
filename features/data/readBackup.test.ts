import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { BACKUP_TABLES } from "./backupFormat";
import { readBackup } from "./readBackup";

const USER = "00000000-0000-4000-8000-00000000000a";
const ACCOUNT = "00000000-0000-4000-8000-0000000000a1";
const CATEGORY = "00000000-0000-4000-8000-0000000000a2";
const NOT_IN_FILE = "00000000-0000-4000-8000-0000000000ff";

const DAMAGED = "This backup file is damaged or incomplete, so nothing was restored. Try another backup.";

const SETTINGS = {
  user_id: USER,
  base_currency: "USD",
  countries: null,
  backup_attempted_at: null,
  backup_succeeded_at: null,
};

/** A whole backup with one category and one settings row. Synthetic, as is every value here. */
function backup() {
  return {
    formatVersion: 6 as unknown,
    madeAt: "2026-12-24T08:15:30.000Z" as unknown,
    counts: {
      accounts: 0,
      savings_balances: 0,
      categories: 1,
      trips: 0,
      trip_categories: 0,
      transactions: 0,
      reimbursement_links: 0,
      transaction_parts: 0,
      rules: 0,
      budget_amounts: 0,
      fx_rates: 0,
      settings: 1,
    } as Record<string, unknown>,
    rows: {
      accounts: [],
      savings_balances: [],
      categories: [{ id: CATEGORY, user_id: USER, name: "Groceries", position: 0 }],
      trips: [],
      trip_categories: [],
      transactions: [],
      reimbursement_links: [],
      transaction_parts: [],
      rules: [],
      budget_amounts: [],
      fx_rates: [],
      settings: [SETTINGS],
    } as Record<string, unknown>,
  };
}

function json(data: unknown): Uint8Array {
  return strToU8(JSON.stringify(data));
}

/** Stored, not compressed, so a test can find a word in the zip and change it. */
function zip(data: unknown, name = "data.json"): Uint8Array {
  return zipSync({ "settings.csv": strToU8("x"), [name]: json(data) }, { level: 0 });
}

function changed(change: (data: ReturnType<typeof backup>) => void) {
  const data = backup();
  change(data);
  return data;
}

/** A row with every column of its table, empty but for its owner and `values`. */
function row(table: string, values: Record<string, unknown>): Record<string, unknown> {
  const columns: readonly string[] = BACKUP_TABLES.find(({ name }) => name === table)?.columns ?? [];
  const blank = Object.fromEntries(columns.map((column) => [column, null]));
  return { ...blank, user_id: USER, ...values };
}

/** The whole backup, with one account and `rows` in `table`. */
function withRows(table: string, rows: Record<string, unknown>[]) {
  return changed((data) => {
    data.rows.accounts = [row("accounts", { id: ACCOUNT })];
    data.counts.accounts = 1;
    data.rows[table] = rows;
    data.counts[table] = rows.length;
  });
}

describe("reading a backup to restore", () => {
  it("reads the exact copy out of the zip, and says its checksum matched", () => {
    expect(readBackup(zip(backup()))).toEqual({ ok: true, data: backup(), hasChecksum: true });
  });

  it("reads data.json by itself, for a Mac whose Safari unzipped the download, and says it has no checksum", () => {
    expect(readBackup(json(backup()))).toEqual({ ok: true, data: backup(), hasChecksum: false });
  });

  it("refuses a zip with a single changed letter, which still parses", () => {
    const bytes = zip(backup());
    const at = Buffer.from(bytes).indexOf("Groceries");
    bytes[at] = "B".charCodeAt(0);

    expect(readBackup(bytes)).toEqual({ ok: false, message: DAMAGED });
  });

  it("refuses a zip that's cut short", () => {
    const bytes = zip(backup());
    expect(readBackup(bytes.slice(0, bytes.length - 40))).toEqual({ ok: false, message: DAMAGED });
  });

  it("refuses a zip with no data.json", () => {
    expect(readBackup(zip(backup(), "other.json"))).toEqual({ ok: false, message: DAMAGED });
  });

  it("refuses data.json that's cut short, empty, or not text", () => {
    const whole = json(backup());
    for (const bytes of [whole.slice(0, -1), new Uint8Array(), new Uint8Array([0xff, 0xfe, 0x00])]) {
      expect(readBackup(bytes)).toEqual({ ok: false, message: DAMAGED });
    }
  });

  it("refuses an older format, naming both numbers and where the steps for it are", () => {
    expect(readBackup(zip(changed((data) => (data.formatVersion = 5))))).toEqual({
      ok: false,
      message:
        "This backup is in format 5 and this script restores format 6, so nothing was restored. Follow \"Restore an older backup\" in docs/restore.md.",
    });
  });

  it("refuses a newer format, and says to update the code", () => {
    expect(readBackup(zip(changed((data) => (data.formatVersion = 7))))).toEqual({
      ok: false,
      message:
        "This backup is in format 7 and this script restores format 6, so nothing was restored. Get the newest code with step 3 in docs/restore.md, then run the restore again.",
    });
  });

  it.each([
    ["no format version", (data) => delete (data as Record<string, unknown>).formatVersion],
    ["a format version that isn't a whole number", (data) => (data.formatVersion = 1.5)],
    ["a format version that's text", (data) => (data.formatVersion = "SYNTHETIC SHOP")],
    ["a count above its rows", (data) => (data.counts.categories = 2)],
    ["a count below its rows", (data) => (data.counts.settings = 0)],
    ["a count that isn't there", (data) => delete data.counts.rules],
    ["a table that isn't there", (data) => delete data.rows.rules],
    ["a table the format doesn't have", (data) => (data.rows.extra = [])],
    ["a table that isn't a list", (data) => (data.rows.rules = {})],
    ["a row that isn't a row", (data) => (data.rows.categories = [null])],
    ["a row with a column missing", (data) => (data.rows.settings = [{ ...SETTINGS, countries: undefined }])],
    [
      "a row with a column the table doesn't have",
      (data) =>
        (data.rows.settings = [{ ...SETTINGS, extra: 1 }]),
    ],
    [
      "a value that isn't one stored value",
      (data) => (data.rows.settings = [{ ...SETTINGS, base_currency: ["USD"] }]),
    ],
    [
      "rows of two owners",
      (data) =>
        (data.rows.settings = [{ ...SETTINGS, user_id: CATEGORY }]),
    ],
  ] satisfies [string, (data: ReturnType<typeof backup>) => unknown][])(
    "refuses a file with %s",
    (_name, change) => {
      expect(readBackup(json(changed(change)))).toEqual({ ok: false, message: DAMAGED });
    },
  );

  // The database would refuse each of these too, but only once other tables are in.
  it.each([
    ["transactions", { account_id: NOT_IN_FILE }],
    ["transactions", { account_id: ACCOUNT, category_id: NOT_IN_FILE }],
    ["transactions", { account_id: ACCOUNT, suggested_category_id: NOT_IN_FILE }],
    ["transactions", { account_id: ACCOUNT, trip_id: NOT_IN_FILE }],
    ["transactions", { account_id: ACCOUNT, trip_category_id: NOT_IN_FILE }],
    ["trip_categories", { trip_id: NOT_IN_FILE }],
    ["savings_balances", { account_id: NOT_IN_FILE }],
    ["rules", { category_id: NOT_IN_FILE }],
    ["budget_amounts", { category_id: NOT_IN_FILE }],
    ["reimbursement_links", { payment_id: NOT_IN_FILE }],
    ["reimbursement_links", { reimbursement_id: NOT_IN_FILE }],
    ["transaction_parts", { transaction_id: NOT_IN_FILE }],
    ["transaction_parts", { category_id: NOT_IN_FILE }],
    ["transaction_parts", { trip_id: NOT_IN_FILE }],
    // An ID that's in the file, but as another kind of thing.
    ["rules", { category_id: ACCOUNT }],
  ])("refuses a row in %s whose %j isn't in the file", (table, values) => {
    expect(readBackup(json(withRows(table, [row(table, values)])))).toEqual({
      ok: false,
      message: DAMAGED,
    });
  });

  it("takes rows whose account and categories are in the file, or empty", () => {
    const transactions = [
      row("transactions", { account_id: ACCOUNT }),
      row("transactions", {
        account_id: ACCOUNT,
        category_id: CATEGORY,
        suggested_category_id: CATEGORY,
      }),
    ];
    expect(readBackup(json(withRows("transactions", transactions)))).toMatchObject({ ok: true });
  });

  const SPLIT = "00000000-0000-4000-8000-0000000000d1";
  it.each<[string, boolean, string, readonly number[]]>([
    ["two parts that add up", true, "split", [-3000, -796]],
    ["a cent too much", false, "split", [-3000, -797]],
    ["one part", false, "split", [-3796]],
    ["no parts", false, "split", []],
    ["a part with the other sign", false, "split", [-3896, 100]],
    ["a part of zero", false, "split", [-3796, 0]],
    ["parts on a row that isn't split", false, "spending", [-3000, -796]],
  ])("a row with %s is taken: %s", (_name, taken, type, amounts) => {
    const split = row("transactions", { id: SPLIT, account_id: ACCOUNT, type, amount_minor: -3796 });
    const file = withRows("transactions", [split]);
    const parts: Record<string, unknown>[] = amounts.map((amount_minor) =>
      row("transaction_parts", { transaction_id: SPLIT, amount_minor }),
    );
    Object.assign(file.rows, { transaction_parts: parts });
    file.counts.transaction_parts = parts.length;

    expect(readBackup(json(file)).ok).toBe(taken);
  });

  it("takes half a transfer pair, because the app can store one", () => {
    const half = row("transactions", { account_id: ACCOUNT, transfer_pair_id: NOT_IN_FILE });
    expect(readBackup(json(withRows("transactions", [half])))).toMatchObject({ ok: true });
  });
});
