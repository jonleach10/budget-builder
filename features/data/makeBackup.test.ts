import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { expectReports } from "@/features/monitoring/__fixtures__/expectReports";
import { fakeReporter } from "@/features/monitoring/__fixtures__/fakeReporter";
import { REFUSED } from "@/lib/__fixtures__/replyingClient";
import { BACKUP_TABLES, type BackupTableName } from "./backupFormat";
import { makeBackup } from "./makeBackup";

/**
 * What a backup reports when it stops. The messages on screen, against the real
 * schema, are supabase/tests/backup.test.ts's to check.
 */

/** A row of the table, with every column the backup knows. */
function row(table: BackupTableName): Record<string, unknown> {
  const columns = BACKUP_TABLES.find(({ name }) => name === table)?.columns ?? [];
  return Object.fromEntries(columns.map((column) => [column, "SAMPLE REWE 12.50"]));
}

type Database = {
  settings?: Record<string, unknown>[];
  /** Rows a table is said to have, apart from what a read gives. */
  counted?: Partial<Record<BackupTableName, number>>;
  /** A row that shows up between the two passes. */
  addedMeanwhile?: BackupTableName;
  refuse?: "reads" | "counts";
};

function database({ settings = [row("settings")], counted = {}, addedMeanwhile, refuse }: Database) {
  const reads: Record<string, number> = {};

  function answer(table: BackupTableName, head: boolean) {
    if (refuse === (head ? "counts" : "reads")) return REFUSED;
    const rows = table === "settings" ? settings : [];
    if (head) return { data: null, error: null, count: counted[table] ?? rows.length };
    reads[table] = (reads[table] ?? 0) + 1;
    const added = addedMeanwhile === table && reads[table] > 1 ? [row(table)] : [];
    return { data: [...rows, ...added], error: null, count: null };
  }

  function from(table: BackupTableName) {
    let head = false;
    const query = {
      select(_columns: string, options: { head?: boolean } = {}) {
        head = options.head === true;
        return query;
      },
      order: () => query,
      range: () => query,
      then: (onDone: (reply: unknown) => unknown) => Promise.resolve(answer(table, head)).then(onDone),
    };
    return query;
  }
  return { from } as unknown as SupabaseClient;
}

const withoutCountries = Object.fromEntries(
  Object.entries(row("settings")).filter(([column]) => column !== "countries"),
);

describe("makeBackup reports", () => {
  it.each<[string, Database, string, string[]]>([
    ["a table that comes back short", { counted: { transactions: 3 } }, "came back incomplete", ["table-incomplete"]],
    ["no table it can read", { settings: [] }, "can't be read", ["nothing-readable"]],
    ["a refused read", { refuse: "reads" }, "didn't finish", ["read-backup"]],
    ["a refused count", { refuse: "counts" }, "didn't finish", ["count-backup-rows"]],
  ])("%s, by name alone", async (_what, state, said, codes) => {
    const { report, reported } = fakeReporter();

    const result = await makeBackup(database(state), new Date(), report);

    expect(result).toMatchObject({ ok: false, message: expect.stringContaining(said) });
    expectReports(reported, codes);
  });

  it.each<[string, Database, string]>([
    ["an app older than its database", { settings: [{ ...row("settings"), extra: "SAMPLE" }] }, "app is older"],
    ["an app newer than its database", { settings: [withoutCountries] }, "app is newer"],
    ["a change during the backup", { addedMeanwhile: "rules" }, "Something changed"],
  ])("nothing for %s, which the message explains", async (_what, state, said) => {
    const { report, reported } = fakeReporter();

    const result = await makeBackup(database(state), new Date(), report);

    expect(result).toMatchObject({ ok: false, message: expect.stringContaining(said) });
    expectReports(reported, []);
  });

  it("nothing when it works", async () => {
    const { report, reported } = fakeReporter();

    expect(await makeBackup(database({}), new Date(), report)).toMatchObject({ ok: true });
    expectReports(reported, []);
  });
});
