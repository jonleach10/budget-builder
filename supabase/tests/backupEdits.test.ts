import type { PGlite } from "@electric-sql/pglite";
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import {
  BACKUP_DATA_FILE,
  type BackupData,
  type BackupTableName,
} from "@/features/data/backupFormat";
import { makeBackup, type BackupResult } from "@/features/data/makeBackup";
import { moveWithin, type Positioned } from "@/lib/ordering";
import { ignoreReports } from "@/features/monitoring/__fixtures__/fakeReporter";
import { apiReads } from "./apiReads";
import { createTestDatabase, insertTransaction, OWNER, withMfa } from "./harness";

/**
 * Edits made while a backup runs, as from a phone or a second tab. A backup
 * reads every table twice, one full pass and then the other, with the count of
 * rows between them. All rows are synthetic.
 */
const CHANGED =
  "Something changed while the backup was being made, so no file was made. Try the backup again.";

const NEW_CATEGORY = "00000000-0000-4000-8000-0000000000e1";
const PAIR = "00000000-0000-4000-8000-0000000000d1";

/** Deletes an unused category, adds one, and uses it, so no table's count changes. */
const SWAP_CATEGORY = `
  delete from public.categories where user_id = '${OWNER.id}' and name = 'Unused';
  insert into public.categories (id, user_id, name)
    values ('${NEW_CATEGORY}', '${OWNER.id}', 'Pets');
  update public.transactions
    set type = 'spending', category_id = '${NEW_CATEGORY}', category_source = 'manual'
    where user_id = '${OWNER.id}';
`;

/** The nth request for a table's rows, or for its count, before it's answered. */
type Moment = { table: BackupTableName; read: number } | { table: BackupTableName; count: true };

/** Makes a backup, and runs the edit at that moment. */
async function backUpWithEdit(db: PGlite, moment: Moment, edit: string) {
  let reads = 0;
  let edits = 0;
  const client = apiReads(db, withMfa(OWNER), {
    async beforeReply({ table, head }) {
      if (table !== moment.table) return;
      if (!head) reads += 1;
      const now = "count" in moment ? head : !head && reads === moment.read;
      if (!now) return;
      edits += 1;
      await db.exec(edit);
    },
  });
  const result = await makeBackup(client, new Date("2026-12-24T08:15:30.000Z"), ignoreReports);
  expect(edits, "the edit ran once").toBe(1);
  return result;
}

/** The backup's message, or that it made a file, so a failing test never prints a zip. */
async function saidAfter(db: PGlite, moment: Moment, edit: string): Promise<string> {
  const result = await backUpWithEdit(db, moment, edit);
  return result.ok ? "a file was made" : result.message;
}

/** What the file's exact copy holds. */
function dataIn(result: BackupResult): BackupData {
  if (!result.ok) throw new Error(result.message);
  return JSON.parse(strFromU8(unzipSync(result.file.bytes)[BACKUP_DATA_FILE])) as BackupData;
}

async function databaseWith(sql: string): Promise<PGlite> {
  const db = await createTestDatabase();
  await db.exec(sql);
  return db;
}

function unusedCategory(): Promise<PGlite> {
  return databaseWith(
    `insert into public.categories (user_id, name) values ('${OWNER.id}', 'Unused')`,
  );
}

describe("an edit while a backup runs", () => {
  it.each([
    ["the first pass", 1],
    ["the second pass", 2],
  ])(
    "gives no file when a row gets a category added after categories were read, in %s",
    async (_pass, read) => {
      const db = await unusedCategory();

      await expect(
        saidAfter(db, { table: "transactions", read }, SWAP_CATEGORY),
      ).resolves.toBe(CHANGED);
    },
    30_000,
  );

  it.each([
    ["the first pass", 2],
    ["the second pass", 4],
  ])(
    "gives no file when a transfer is paired between two pages of transactions, in %s",
    async (_pass, read) => {
      // The two sides sit on different pages, so one page could hold half a pair.
      const db = await databaseWith(`
        ${insertTransaction(OWNER, "pair-out", { posted_on: "'2026-01-01'" })};
        ${insertTransaction(OWNER, "pair-in", { posted_on: "'2026-12-01'" })};
        insert into public.transactions (user_id, account_id, fingerprint, posted_on,
          amount_minor, currency, description, base_amount_minor, base_currency, base_rate)
        select '${OWNER.id}', '${OWNER.accountId}', 'many-' || n, '2026-06-01',
          n, 'USD', 'SYNTHETIC', n, 'USD', '1' from generate_series(1, 1200) as n;
      `);

      await expect(
        saidAfter(
          db,
          { table: "transactions", read },
          `update public.transactions set type = 'transfer', transfer_pair_id = '${PAIR}'
           where fingerprint in ('pair-out', 'pair-in')`,
        ),
      ).resolves.toBe(CHANGED);
    },
    30_000,
  );

  it("gives no file when a value changes between the passes, though every count matches", async () => {
    const db = await createTestDatabase();

    await expect(
      saidAfter(
        db,
        { table: "budget_amounts", count: true },
        `update public.budget_amounts set amount_minor = 1 where user_id = '${OWNER.id}'`,
      ),
    ).resolves.toBe(CHANGED);
  }, 30_000);

  it("holds the later state, whole, when the edit lands before the rows it touches are read", async () => {
    const db = await unusedCategory();

    const data = dataIn(
      await backUpWithEdit(db, { table: "accounts", read: 1 }, SWAP_CATEGORY),
    );

    expect(data.rows.categories.map(({ name }) => name).sort()).toEqual(["Groceries", "Pets"]);
    expect(data.rows.transactions.map((row) => row.category_id)).toEqual([NEW_CATEGORY]);
  }, 30_000);

  it.each([
    ["is saved", insertTransaction(OWNER, "saved-mid-backup")],
    ["goes", `delete from public.transactions where user_id = '${OWNER.id}'`],
  ])("gives no file when a row %s after its table was read", async (_change, edit) => {
    const db = await createTestDatabase();

    // Settings are read last in a pass, so transactions have been read by then.
    await expect(saidAfter(db, { table: "settings", read: 1 }, edit)).resolves.toBe(
      CHANGED,
    );
  }, 30_000);

  it.each([
    ["rules", "match_on, value, type", "'descriptionContains', 'SYNTHETIC ' || n, 'spending'"],
    ["categories", "name", "'Synthetic ' || n"],
  ] as const)(
    "holds each of the %s once when one is moved between two pages, in both passes alike",
    async (table, columns, values) => {
      const db = await databaseWith(`
        insert into public.${table} (user_id, position, ${columns})
        select '${OWNER.id}', n, ${values} from generate_series(1, 1200) as n
      `);
      const inOrder = async () => {
        const { rows } = await db.query<Positioned>(
          `select id, position from public.${table} where user_id = $1 order by position, id`,
          [OWNER.id],
        );
        return rows;
      };
      const stored = await inOrder();
      // The first row on the second page, in the order the screens show.
      const moved = stored[1000].id;

      let reads = 0;
      const client = apiReads(db, withMfa(OWNER), {
        // Moved up before each pass's second page, and back before the second
        // pass, so both passes see the same and the two can't tell. Sorted by
        // position, both would read its neighbor twice and never read it.
        async beforeReply(request) {
          if (request.head || request.table !== table) return;
          reads += 1;
          if (reads === 1) return;
          const direction = reads === 3 ? "down" : "up";
          for (const { id, position } of moveWithin(await inOrder(), moved, direction)) {
            await db.query(`update public.${table} set position = $1 where id = $2`, [position, id]);
          }
        },
      });
      const result = await makeBackup(client, new Date("2026-12-24T08:15:30.000Z"), ignoreReports);

      expect(reads, "two pages in each pass").toBe(4);
      const kept = dataIn(result).rows[table].map(({ id }) => String(id));
      const missing = stored.filter(({ id }) => !kept.includes(id)).length;
      const repeated = kept.length - new Set(kept).size;
      expect({ rows: kept.length, missing, repeated }).toEqual({
        rows: 1201,
        missing: 0,
        repeated: 0,
      });
    },
    30_000,
  );

  it("gives no file when a row deleted between two pages hides one that's still stored", async () => {
    const db = await databaseWith(`
      insert into public.fx_rates (user_id, rate_date, base, quote, rate)
      select '${OWNER.id}', date '2000-01-01' + day, 'EUR', 'USD', '1.1'
      from generate_series(1, 1500) as day
    `);

    // The rows after the deleted one move up, so the second page skips one, and
    // the number of rows read matches the number stored.
    await expect(
      saidAfter(
        db,
        { table: "fx_rates", read: 2 },
        "delete from public.fx_rates where rate_date = '2000-01-02'",
      ),
    ).resolves.toBe(CHANGED);
  }, 30_000);
});
