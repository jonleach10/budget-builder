import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { readBackup } from "./readBackup";

const USER = "00000000-0000-4000-8000-00000000000a";
const CATEGORY = "00000000-0000-4000-8000-0000000000a2";

const DAMAGED = "This backup file is damaged or incomplete, so nothing was restored. Try another backup.";

/** A whole backup with one category and one settings row. Synthetic, as is every value here. */
function backup() {
  return {
    formatVersion: 1 as unknown,
    madeAt: "2026-12-24T08:15:30.000Z" as unknown,
    counts: {
      accounts: 0,
      categories: 1,
      transactions: 0,
      rules: 0,
      budget_amounts: 0,
      fx_rates: 0,
      settings: 1,
    } as Record<string, unknown>,
    rows: {
      accounts: [],
      categories: [{ id: CATEGORY, user_id: USER, name: "Groceries", position: 0 }],
      transactions: [],
      rules: [],
      budget_amounts: [],
      fx_rates: [],
      settings: [{ user_id: USER, base_currency: "USD", countries: null }],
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

describe("reading a backup to restore", () => {
  it("reads the exact copy out of the zip", () => {
    expect(readBackup(zip(backup()))).toEqual({ ok: true, data: backup() });
  });

  it("reads data.json by itself, for a Mac whose Safari unzipped the download", () => {
    expect(readBackup(json(backup()))).toEqual({ ok: true, data: backup() });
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

  it("refuses a format version it doesn't know, and says to use matching code", () => {
    expect(readBackup(zip(changed((data) => (data.formatVersion = 2))))).toEqual({
      ok: false,
      message:
        "This backup has a format version this script can't restore, so nothing was restored. Use the version of the repo that made the backup.",
    });
  });

  it.each([
    ["no format version", (data) => delete (data as Record<string, unknown>).formatVersion],
    ["a count above its rows", (data) => (data.counts.categories = 2)],
    ["a count below its rows", (data) => (data.counts.settings = 0)],
    ["a count that isn't there", (data) => delete data.counts.rules],
    ["a table that isn't there", (data) => delete data.rows.rules],
    ["a table the format doesn't have", (data) => (data.rows.extra = [])],
    ["a table that isn't a list", (data) => (data.rows.rules = {})],
    ["a row that isn't a row", (data) => (data.rows.categories = [null])],
    ["a row with a column missing", (data) => (data.rows.settings = [{ user_id: USER, base_currency: "USD" }])],
    [
      "a row with a column the table doesn't have",
      (data) =>
        (data.rows.settings = [{ user_id: USER, base_currency: "USD", countries: null, extra: 1 }]),
    ],
    [
      "a value that isn't one stored value",
      (data) => (data.rows.settings = [{ user_id: USER, base_currency: ["USD"], countries: null }]),
    ],
    [
      "rows of two owners",
      (data) =>
        (data.rows.settings = [{ user_id: CATEGORY, base_currency: "USD", countries: null }]),
    ],
  ] satisfies [string, (data: ReturnType<typeof backup>) => unknown][])(
    "refuses a file with %s",
    (_name, change) => {
      expect(readBackup(json(changed(change)))).toEqual({ ok: false, message: DAMAGED });
    },
  );
});
