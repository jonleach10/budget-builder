import type { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { readStoredTransactions } from "@/features/import/storedTransactions";
import { labelGroup } from "@/features/review/groupLabel";
import { buildReviewInbox, reviewSourceFromAllRows } from "@/features/review/reviewInbox";
import {
  changesFor,
  editRows,
  IN_REVIEW,
  writeRows,
  type RowEdit,
  type RowEditStore,
} from "@/features/transactions/rowEdits";
import { rowEditStore } from "@/features/transactions/rowEditStore";
import { ignoreReports } from "@/features/monitoring/__fixtures__/fakeReporter";
import { databaseClient } from "./databaseClient";
import {
  createTestDatabase,
  insertTransaction,
  OTHER,
  OWNER,
  passwordOnly,
} from "./harness";

const LOG_METHODS = ["log", "info", "warn", "error", "debug"] as const;

const NOT_SAVED = { ok: false, message: "These rows weren't saved. Try again." };

let db: PGlite;

beforeAll(async () => {
  db = await createTestDatabase();
}, 60_000);

// These writes commit, as the app's do, so each test starts from the seeded rows.
beforeEach(async () => {
  await db.exec(`
    delete from public.transactions where fingerprint <> 'seeded';
    delete from public.categories where name = 'Dining';
  `);
});

afterEach(() => {
  vi.restoreAllMocks();
});

function idFor(index: number): string {
  return `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
}

/** Stores rows in review, all from one merchant, and gives their IDs. */
async function addGroup(
  count: number,
  extra: Readonly<Record<string, string>> = {},
  first = 100,
): Promise<string[]> {
  const ids = Array.from({ length: count }, (_, index) => idFor(first + index));
  for (const id of ids) {
    await db.exec(insertTransaction(OWNER, `row-${id}`, { id: `'${id}'`, ...extra }));
  }
  return ids;
}

type Decisions = {
  id: string;
  type: string | null;
  category_id: string | null;
  category_source: string | null;
};

async function decisionsOn(ids: readonly string[]): Promise<Decisions[]> {
  const { rows } = await db.query<Decisions>(
    `select id, type, category_id, category_source from public.transactions
     where id = any($1::uuid[]) order by id`,
    [ids],
  );
  return rows;
}

async function addCategory(name: string): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `insert into public.categories (user_id, name) values ($1, $2) returning id`,
    [OWNER.id, name],
  );
  return rows[0].id;
}

function accept(ids: readonly string[], edit: RowEdit, batchSize?: number) {
  return editRows(rowEditStore(databaseClient(db), ignoreReports), ids, edit, batchSize);
}

/** The real store, keeping the IDs each batch sent, failing from one batch on. */
function batchingStore(failFrom = Number.POSITIVE_INFINITY) {
  const real = rowEditStore(databaseClient(db), ignoreReports);
  const batches: string[][] = [];
  const store: RowEditStore = {
    ...real,
    async updateInReview(ids, kinds, changes) {
      // Each batch is one write, so this sees every batch once.
      batches.push([...ids]);
      if (batches.length > failFrom) return "failed";
      return real.updateInReview(ids, kinds, changes);
    },
  };
  return { store, batches };
}

/** A whole or partial save: `total` is how many rows were sent. */
function saved(rows: number, total: number) {
  return {
    ok: true,
    notice: `${rows} rows were saved.`,
    saved: rows,
    total,
  };
}

const SPENDING_GROCERIES = {
  type: "spending",
  category_id: OWNER.categoryId,
  category_source: "manual",
};

describe("accepting a group", () => {
  it("gives every row the category, as spending, with a manual source", async () => {
    const ids = await addGroup(3);

    const result = await accept(ids, { categoryId: OWNER.categoryId });

    expect(result).toEqual(saved(3, 3));
    for (const row of await decisionsOn(ids)) {
      expect(row).toMatchObject(SPENDING_GROCERIES);
    }
  });

  it("accepts a group of rows with redacted text as a whole", async () => {
    const ids = await addGroup(2, { description: "'PAY [REDACTED]'" });

    const result = await accept(ids, { categoryId: OWNER.categoryId });

    expect(result).toEqual(saved(2, 2));
    for (const row of await decisionsOn(ids)) {
      expect(row).toMatchObject(SPENDING_GROCERIES);
    }
  });

  it("says 1 row for a group of one", async () => {
    const ids = await addGroup(1);

    await expect(accept(ids, { categoryId: OWNER.categoryId })).resolves.toEqual({
      ok: true,
      notice: "1 row was saved.",
      saved: 1,
      total: 1,
    });
  });

  it("gives every row a type other than spending, with no category", async () => {
    const ids = await addGroup(2);

    await accept(ids, { type: "income" });

    for (const row of await decisionsOn(ids)) {
      expect(row).toMatchObject({
        type: "income",
        category_id: null,
        category_source: null,
      });
    }
  });

  it("takes spending rows with no category as well as rows with no type", async () => {
    const untyped = await addGroup(1);
    const spending = await addGroup(1, { type: "'spending'" }, 200);

    const result = await accept([...untyped, ...spending], {
      categoryId: OWNER.categoryId,
    });

    expect(result).toEqual(saved(2, 2));
    for (const row of await decisionsOn([...untyped, ...spending])) {
      expect(row).toMatchObject(SPENDING_GROCERIES);
    }
  });

  it("leaves a row the owner decided another way since the inbox loaded", async () => {
    const dining = await addCategory("Dining");
    const [changed, ...rest] = await addGroup(3);
    await db.exec(
      `update public.transactions set type = 'spending', category_id = '${dining}',
       category_source = 'manual' where id = '${changed}'`,
    );

    const result = await accept([changed, ...rest], {
      categoryId: OWNER.categoryId,
    });

    // Fewer saved than sent, so the inbox offers no rule for this accept.
    expect(result).toEqual(saved(2, 3));
    await expect(decisionsOn([changed])).resolves.toMatchObject([
      { type: "spending", category_id: dining },
    ]);
  });

  it("leaves a row the owner hid since the inbox loaded", async () => {
    const [hidden, ...rest] = await addGroup(3);
    await db.exec(`update public.transactions set hidden = true where id = '${hidden}'`);

    const result = await accept([hidden, ...rest], {
      categoryId: OWNER.categoryId,
    });

    expect(result).toEqual(saved(2, 3));
    await expect(decisionsOn([hidden])).resolves.toMatchObject([
      { type: null, category_id: null },
    ]);
  });

  it("leaves a row that was given a type since the inbox loaded", async () => {
    const [changed] = await addGroup(1, { type: "'income'" });

    const result = await accept([changed], { categoryId: OWNER.categoryId });

    expect(result).toEqual({
      ok: false,
      message: "These rows have changed, so none were saved. Check the rows, then try again.",
    });
    await expect(decisionsOn([changed])).resolves.toMatchObject([
      { type: "income", category_id: null },
    ]);
  });

  it("teaches past categories, so the merchant's next row gets a suggestion", async () => {
    const ids = await addGroup(2);
    await accept(ids, { categoryId: OWNER.categoryId });
    await addGroup(1, {}, 300);

    const inbox = buildReviewInbox(
      reviewSourceFromAllRows({
        rows: await readStoredTransactions(databaseClient(db)),
        accounts: [{ id: OWNER.accountId, name: "Checking", country: "US" }],
        pairingAccounts: [{ id: OWNER.accountId, format: "chase-bank" }],
        categories: [{ id: OWNER.categoryId, name: "Groceries", position: 0 }],
        thisMonth: "2026-11",
      }),
    );

    // The seeded row is the same merchant, and still in review.
    expect(inbox.groups).toHaveLength(1);
    const left = inbox.groups[0].rows.map(({ id }) => id);
    expect(left).toContain(idFor(300));
    for (const id of ids) expect(left).not.toContain(id);
    expect(inbox.groups[0].suggestion).toEqual({
      categoryId: OWNER.categoryId,
      name: "Groceries",
    });
  });
});

describe("Change All on a group", () => {
  it("sets the label alone, so every row keeps its type and stays in review", async () => {
    const untyped = await addGroup(1);
    const spending = await addGroup(1, { type: "'spending'", note: "'Old name'" }, 200);
    const [decided] = await addGroup(1, {}, 300);
    await db.exec(
      `update public.transactions set type = 'income' where id = '${decided}'`,
    );

    const result = await labelGroup(
      rowEditStore(databaseClient(db), ignoreReports),
      [...untyped, ...spending, decided],
      "Corner Market",
    );

    expect(result).toMatchObject({ ok: true, saved: 2, total: 3 });
    const { rows } = await db.query<Decisions & { note: string | null }>(
      `select id, type, category_id, category_source, note from public.transactions
       where id = any($1::uuid[]) order by id`,
      [[...untyped, ...spending, decided]],
    );
    expect(rows).toEqual([
      { id: untyped[0], type: null, category_id: null, category_source: null, note: "Corner Market" },
      { id: spending[0], type: "spending", category_id: null, category_source: null, note: "Corner Market" },
      { id: decided, type: "income", category_id: null, category_source: null, note: null },
    ]);
  });
});

describe("a large group", () => {
  it("saves in batches", async () => {
    const ids = await addGroup(5);
    const { store, batches } = batchingStore();

    const result = await editRows(store, ids, { categoryId: OWNER.categoryId }, 2);

    expect(result).toEqual(saved(5, 5));
    expect(batches).toEqual([ids.slice(0, 2), ids.slice(2, 4), ids.slice(4)]);
  });

  it("uses batches of 100 unless told otherwise", async () => {
    const ids = await addGroup(101);
    const { store, batches } = batchingStore();

    await editRows(store, ids, { categoryId: OWNER.categoryId });

    expect(batches.map((batch) => batch.length)).toEqual([100, 1]);
  });

  it("keeps saved rows saved when a batch fails, and says how many", async () => {
    const ids = await addGroup(5);
    const { store } = batchingStore(1);

    const result = await editRows(store, ids, { categoryId: OWNER.categoryId }, 2);

    expect(result).toEqual({
      ok: false,
      message:
        "2 of 5 rows were saved. The rest are still in the inbox. Accept the group again to finish.",
    });
    const rows = await decisionsOn(ids);
    expect(rows.slice(0, 2)).toMatchObject([SPENDING_GROCERIES, SPENDING_GROCERIES]);
    for (const row of rows.slice(2)) {
      expect(row).toMatchObject({ type: null, category_id: null });
    }
  });

  it("can be accepted again after a failed batch, and finishes", async () => {
    const ids = await addGroup(5);
    await editRows(batchingStore(1).store, ids, { categoryId: OWNER.categoryId }, 2);

    const result = await accept(ids, { categoryId: OWNER.categoryId }, 2);

    expect(result).toEqual(saved(3, 5));
    for (const row of await decisionsOn(ids)) {
      expect(row).toMatchObject(SPENDING_GROCERIES);
    }
  });

  it("says nothing was saved when the first batch fails", async () => {
    const ids = await addGroup(3);

    const result = await editRows(
      batchingStore(0).store,
      ids,
      { categoryId: OWNER.categoryId },
      2,
    );

    expect(result).toEqual(NOT_SAVED);
    for (const row of await decisionsOn(ids)) {
      expect(row).toMatchObject({ type: null, category_id: null });
    }
  });

  it("says this row for a group of one that fails", async () => {
    const ids = await addGroup(1);

    await expect(
      editRows(batchingStore(0).store, ids, { categoryId: OWNER.categoryId }),
    ).resolves.toEqual({ ok: false, message: "This row wasn't saved. Try again." });
  });
});

describe("a group that can't be accepted", () => {
  it.each<[string, unknown, unknown]>([
    ["no rows", [], { categoryId: OWNER.categoryId }],
    ["IDs that aren't a list", "row", { categoryId: OWNER.categoryId }],
    ["an ID that isn't text", [1], { categoryId: OWNER.categoryId }],
    ["an unknown type", [idFor(100)], { type: "refund" }],
    // One money-out row in the group would fail the whole write.
    ["Reimbursement", [idFor(100)], { type: "reimbursement" }],
    ["a type and a category that disagree", [idFor(100)], {
      type: "income",
      categoryId: OWNER.categoryId,
    }],
    ["no edit at all", [idFor(100)], null],
  ])("is refused: %s", async (_name, ids, edit) => {
    await addGroup(1);

    const result = await accept(ids as string[], edit as RowEdit);

    expect(result).toEqual(NOT_SAVED);
    await expect(decisionsOn([idFor(100)])).resolves.toMatchObject([
      { type: null, category_id: null },
    ]);
  });

  it("refuses a change to bank data", async () => {
    const ids = await addGroup(1);

    const result = await accept(ids, {
      description: "changed",
      categoryId: OWNER.categoryId,
    } as RowEdit);

    expect(result).toEqual({
      ok: false,
      message: "Bank dates, amounts and descriptions can't be changed.",
    });
  });

  it("refuses another user's rows", async () => {
    const theirs = idFor(900);
    await db.exec(insertTransaction(OTHER, "theirs", { id: `'${theirs}'` }));

    const result = await accept([theirs], { type: "income" });

    expect(result.ok).toBe(false);
    await expect(decisionsOn([theirs])).resolves.toMatchObject([{ type: null }]);
  });

  it("refuses a session that hasn't passed MFA", async () => {
    const ids = await addGroup(2);
    const store = rowEditStore(databaseClient(db, passwordOnly(OWNER)), ignoreReports);

    const result = await editRows(store, ids, { categoryId: OWNER.categoryId });

    expect(result.ok).toBe(false);
    for (const row of await decisionsOn(ids)) {
      expect(row).toMatchObject({ type: null, category_id: null });
    }
  });

  it("keeps row data out of the message and the logs", async () => {
    const ids = await addGroup(3);
    const logged = LOG_METHODS.map((method) =>
      vi.spyOn(console, method).mockImplementation(() => {}),
    );

    const result = await editRows(
      batchingStore(1).store,
      ids,
      { categoryId: OWNER.categoryId, label: "SYNTHETIC SECRET LABEL" },
      2,
    );

    expect(result.ok).toBe(false);
    expect(JSON.stringify(result)).not.toMatch(/SYNTHETIC|0000-4000/);
    for (const spy of logged) expect(spy).not.toHaveBeenCalled();
  });
});

/**
 * Rows in every state a group's IDs can find: both kinds of row in review, and
 * rows a write must leave (decided, hidden, paired, another user's). Their
 * order mixes the kinds, so most batches hold both.
 */
const GRID: [string, Readonly<Record<string, string>>][] = [
  ["untyped", {}],
  ["spending", { type: "'spending'" }],
  ["decided", { type: "'spending'", category_id: `'${OWNER.categoryId}'`, category_source: "'manual'" }],
  ["untyped, labelled", { note: "'Old name'" }],
  ["income", { type: "'income'" }],
  ["spending, labelled", { type: "'spending'", note: "'Old name'" }],
  ["hidden", { hidden: "true" }],
  ["paired", { type: "'transfer'", transfer_pair_id: "'00000000-0000-4000-8000-0000000000d1'" }],
  ["possible duplicate", { possible_duplicate: "true" }],
  ["untyped again", {}],
  ["spending again", { type: "'spending'" }],
];

/** Stores the grid's rows, and one of another user's, and gives every ID, one twice. */
async function addGrid(): Promise<string[]> {
  await db.exec(`delete from public.transactions where fingerprint <> 'seeded'`);
  const ids: string[] = [];
  for (const [index, [, extra]] of GRID.entries()) {
    const id = idFor(500 + index);
    await db.exec(insertTransaction(OWNER, `grid-${id}`, { id: `'${id}'`, ...extra }));
    ids.push(id);
  }
  const theirs = idFor(900);
  await db.exec(insertTransaction(OTHER, "grid-theirs", { id: `'${theirs}'` }));
  return [...ids.slice(0, 4), theirs, ids[1], ...ids.slice(4)];
}

/** Every row as stored, whoever owns it, but the time it was added. */
async function everyRow(): Promise<unknown[]> {
  const { rows } = await db.query<{ row: unknown }>(
    `select to_jsonb(stored) - 'created_at' as row from public.transactions as stored
     order by id`,
  );
  return rows.map(({ row }) => row);
}

/**
 * The batched write as it was before one write a batch: for each batch, a write
 * to its Spending rows, then one to its rows with no type, each with the guards
 * `updateInReview` had. `failAt` is the write (1 for the first) that fails.
 */
async function writeTwiceABatch(
  ids: readonly string[],
  edit: RowEdit,
  batchSize: number,
  failAt = Number.POSITIVE_INFINITY,
): Promise<{ saved: number; failed: boolean }> {
  const client = databaseClient(db);
  const changes = changesFor(IN_REVIEW, edit);
  const unique = [...new Set(ids)];
  let saved = 0;
  let writes = 0;
  for (let start = 0; start < unique.length; start += batchSize) {
    const batch = unique.slice(start, start + batchSize);
    for (const type of ["spending", null] as const) {
      writes += 1;
      if (writes === failAt) return { saved, failed: true };
      const rows = client
        .from("transactions")
        .update(changes)
        .in("id", batch)
        .eq("hidden", false)
        .is("category_id", null)
        .is("transfer_pair_id", null);
      const { data, error } = await (
        type === null ? rows.is("type", null) : rows.eq("type", type)
      ).select("id");
      if (error || data === null) return { saved, failed: true };
      saved += data.length;
    }
  }
  return { saved, failed: false };
}

/** The real store, counting its batched writes, failing from the `failAt`th on. */
function writeCountingStore(failAt = Number.POSITIVE_INFINITY) {
  const real = rowEditStore(databaseClient(db), ignoreReports);
  const calls: Parameters<RowEditStore["updateInReview"]>[] = [];
  const store: RowEditStore = {
    ...real,
    async updateInReview(...args) {
      calls.push(args);
      if (calls.length >= failAt) return "failed";
      return real.updateInReview(...args);
    },
  };
  return { store, calls };
}

const GRID_EDITS: RowEdit[] = [
  { categoryId: OWNER.categoryId },
  { categoryId: null },
  { type: "spending" },
  { type: "income" },
  { type: "transfer" },
  { type: null },
  { label: "Corner Market" },
  { label: "   " },
  { hidden: true },
  { possibleDuplicate: false },
  { categoryId: OWNER.categoryId, label: "Corner Market", hidden: false },
  { type: "personal", label: "Corner Market", possibleDuplicate: false },
];

describe("one write a batch", () => {
  it("writes each batch once, for both kinds of row in review", async () => {
    const ids = await addGroup(5);
    await db.exec(
      `update public.transactions set type = 'spending' where id in ('${ids[1]}', '${ids[4]}')`,
    );
    const { store, calls } = writeCountingStore();

    const result = await editRows(store, ids, { categoryId: OWNER.categoryId }, 2);

    expect(result).toEqual(saved(5, 5));
    expect(calls.map(([batch]) => batch)).toEqual([
      ids.slice(0, 2),
      ids.slice(2, 4),
      ids.slice(4),
    ]);
    for (const row of await decisionsOn(ids)) {
      expect(row).toMatchObject(SPENDING_GROCERIES);
    }
  });

  it.each(GRID_EDITS.flatMap((edit) => [1, 3, 100].map((size) => [edit, size] as const)))(
    "stores what a write per kind stored, and counts the same: %j in batches of %i",
    async (edit, batchSize) => {
      const ids = await addGrid();
      const before = await writeTwiceABatch(ids, edit, batchSize);
      const storedBefore = await everyRow();

      const again = await addGrid();
      const after = await writeRows(rowEditStore(databaseClient(db), ignoreReports), again, edit, batchSize);

      expect(after).toEqual({ ...before, total: new Set(ids).size });
      expect(await everyRow()).toEqual(storedBefore);
    },
  );

  it.each([1, 2, 3])(
    "leaves what a failed batch left before, when batch %i fails",
    async (failedBatch) => {
      const edit = { categoryId: OWNER.categoryId, label: "Corner Market" };
      const ids = await addGrid();
      // Before, a batch's first write failing stopped it there.
      const before = await writeTwiceABatch(ids, edit, 4, 2 * failedBatch - 1);
      const storedBefore = await everyRow();

      const again = await addGrid();
      const after = await writeRows(writeCountingStore(failedBatch).store, again, edit, 4);

      expect(before.failed).toBe(true);
      expect(after).toEqual({ ...before, total: new Set(ids).size });
      expect(await everyRow()).toEqual(storedBefore);
    },
  );

  it("keeps earlier batches saved and leaves the failed batch and later ones in review", async () => {
    const ids = await addGroup(6);
    await db.exec(
      `update public.transactions set type = 'spending' where id in ('${ids[0]}', '${ids[3]}')`,
    );

    const result = await editRows(
      writeCountingStore(2).store,
      ids,
      { categoryId: OWNER.categoryId },
      2,
    );

    expect(result).toEqual({
      ok: false,
      message:
        "2 of 6 rows were saved. The rest are still in the inbox. Accept the group again to finish.",
    });
    const rows = await decisionsOn(ids);
    expect(rows.slice(0, 2)).toMatchObject([SPENDING_GROCERIES, SPENDING_GROCERIES]);
    expect(rows.slice(2).map(({ category_id }) => category_id)).toEqual([null, null, null, null]);
    expect(rows.slice(2).map(({ type }) => type)).toEqual([null, "spending", null, null]);
  });
});
