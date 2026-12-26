import type { PGlite } from "@electric-sql/pglite";
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  readAccounts,
  readCategories,
  readPairingAccounts,
} from "@/features/budget/loadScreens";
import { readStoredTransactions } from "@/features/import/storedTransactions";
import {
  readReviewSource,
  readShownRowsById,
} from "@/features/review/loadReviewInbox";
import {
  buildReviewInbox,
  reviewSourceFromAllRows,
  type ReviewSource,
} from "@/features/review/reviewInbox";
import { inboxRuleOffer, sortCandidates } from "@/features/review/ruleFromCorrection";
import type { Countries } from "@/features/settings/countries";
import { withShownAccounts } from "@/features/settings/shownCountries";
import type { RowEdit } from "@/features/transactions/rowEdits";
import { databaseClient } from "./databaseClient";
import { createTestDatabase, insertTransaction, OWNER } from "./harness";
import { addRandomRows, addReviewAccounts, GIRO } from "./reviewSeed";

const THIS_MONTH = "2026-11";
const MODES: Countries[] = ["us-and-germany", "us-only"];

let db: PGlite;
let client: SupabaseClient;

beforeAll(async () => {
  db = await createTestDatabase();
  await addReviewAccounts(db);
  client = databaseClient(db);
}, 60_000);

beforeEach(async () => {
  await db.exec(`delete from public.transactions`);
});

/** The source as Review read it before: every stored row, every column. */
async function everyRowSource(countries: Countries): Promise<ReviewSource> {
  const [rows, accounts, pairingAccounts, categories] = await Promise.all([
    readStoredTransactions(client),
    readAccounts(client),
    readPairingAccounts(client),
    readCategories(client),
  ]);
  return reviewSourceFromAllRows(
    withShownAccounts(
      { rows, accounts, pairingAccounts, categories, thisMonth: THIS_MONTH },
      countries,
    ),
  );
}

describe.each(MODES)("Review's narrow reads, with %s", (countries) => {
  it.each([1, 2, 3, 4, 5, 6])(
    "build the inbox the full read built, for random rows, seed %i",
    async (seed) => {
      await addRandomRows(db, seed, 160);

      const expected = buildReviewInbox(await everyRowSource(countries));
      const narrow = await readReviewSource(client, THIS_MONTH, countries);

      expect(buildReviewInbox(narrow)).toEqual(expected);
      // The narrow read leaves out decided rows, so it's a real cut.
      expect(narrow.rows.length).toBeLessThan((await everyRowSource(countries)).rows.length);
    },
  );

  it("build it with split rows too, which leave review and make their shops mixed", async () => {
    await addRandomRows(db, 10, 160);
    const before = buildReviewInbox(await readReviewSource(client, THIS_MONTH, countries));
    // One row of each shop that had a suggestion, so each split takes one away.
    const suggested = before.groups.filter(({ suggestion }) => suggestion !== null);
    const { rows } = await db.query<{ id: string; amount_minor: number }>(
      `select id, amount_minor::float8 as amount_minor from public.transactions
       where id = any($1::uuid[]) and abs(amount_minor) > 1 and transfer_pair_id is null`,
      [suggested.map((group) => group.rows[0].id)],
    );
    for (const { id, amount_minor } of rows) {
      const one = amount_minor < 0 ? -1 : 1;
      const { error } = await client.rpc("set_split", {
        p_transaction_id: id,
        p_parts: [
          { amount_minor: one, type: "personal" },
          { amount_minor: amount_minor - one, type: "personal" },
        ],
      });
      expect(error).toBeNull();
    }
    expect(rows.length).toBeGreaterThan(0);

    const after = buildReviewInbox(await readReviewSource(client, THIS_MONTH, countries));

    expect(after).toEqual(buildReviewInbox(await everyRowSource(countries)));
    expect(after.left).toBe(before.left - rows.length);
    const split = new Set(rows.map(({ id }) => id));
    const mixed = suggested.filter((group) => split.has(group.rows[0].id)).map(({ key }) => key);
    for (const { key, suggestion } of after.groups) {
      if (mixed.includes(key)) expect(suggestion, key).toBeNull();
    }
  });

  it("give a rule's sort the same rows", async () => {
    await addRandomRows(db, 7, 200);

    const expected = sortCandidates(await everyRowSource(countries));
    const narrow = await readReviewSource(client, THIS_MONTH, countries, {
      forSorting: true,
    });

    expect(sortCandidates(narrow)).toEqual(expected);
    expect(expected.length).toBeGreaterThan(0);
    expect(narrow.confirmed).toEqual([]);
  });

  it("give an accept the same rule offer for every group", async () => {
    await addRandomRows(db, 8, 200);
    const full = await everyRowSource(countries);
    const groups = buildReviewInbox(full).groups;
    // The accept has saved, so its rows are decided and out of the narrow read.
    const edits: RowEdit[] = [{ type: "income" }, { categoryId: OWNER.categoryId }];
    let offers = 0;

    for (const group of groups) {
      const ids = group.rows.map(({ id }) => id);
      await db.exec(
        `update public.transactions set type = 'income' where id in (${ids.map((id) => `'${id}'`).join(", ")})`,
      );
      const after = await everyRowSource(countries);
      const narrow = await readReviewSource(client, THIS_MONTH, countries, {
        alsoIds: ids,
      });
      for (const edit of edits) {
        const expected = inboxRuleOffer(after, [], ids, edit);
        if (expected !== null) offers += 1;
        expect(inboxRuleOffer(narrow, [], ids, edit)).toEqual(expected);
      }
    }
    expect(offers).toBeGreaterThan(0);
  });

  it("find the rows the browser named, on shown accounts only", async () => {
    await addRandomRows(db, 9, 120);
    const full = await everyRowSource(countries);
    const every = await readStoredTransactions(client);
    const named = [...every.slice(0, 40).map(({ id }) => id), "not-an-id", ""];

    const found = await readShownRowsById(client, named, countries);

    const shownIds = new Set(full.accounts.map(({ id }) => id));
    expect(found.map(({ id }) => id).sort()).toEqual(
      every
        .slice(0, 40)
        .filter(({ accountId }) => shownIds.has(accountId))
        .map(({ id }) => id)
        .sort(),
    );
  });
});

describe("the empty inbox", () => {
  async function emptyOf(countries: Countries) {
    const narrow = buildReviewInbox(await readReviewSource(client, THIS_MONTH, countries));
    const full = buildReviewInbox(await everyRowSource(countries));
    expect(narrow).toEqual(full);
    return narrow.empty?.kind ?? null;
  }

  it("says nothing is imported when no row is stored", async () => {
    await expect(emptyOf("us-and-germany")).resolves.toBe("nothing-imported");
  });

  it("says done when every row was decided by a rule, with nothing confirmed", async () => {
    await db.exec(insertTransaction(OWNER, "decided", { type: "'income'" }));

    await expect(emptyOf("us-and-germany")).resolves.toBe("done");
  });

  it("says nothing is imported with US Only when only German rows are stored", async () => {
    await db.exec(
      insertTransaction(OWNER, "german", {
        account_id: `'${GIRO}'`,
        currency: "'EUR'",
        type: "'income'",
      }),
    );

    await expect(emptyOf("us-only")).resolves.toBe("nothing-imported");
    await expect(emptyOf("us-and-germany")).resolves.toBe("done");
  });

  it("says done with US Only when a decided US row is stored", async () => {
    await db.exec(insertTransaction(OWNER, "decided", { type: "'saved'" }));

    await expect(emptyOf("us-only")).resolves.toBe("done");
  });
});
