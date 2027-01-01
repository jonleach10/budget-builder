import type { PGlite } from "@electric-sql/pglite";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  fromReviewRow,
  REVIEW_COLUMNS,
  type ReviewRow,
} from "@/features/import/storedTransactions";
import { acceptGroupAction } from "@/features/review/actions";
import {
  readReviewSource,
  readReviewSourceAround,
} from "@/features/review/loadReviewInbox";
import { buildReviewInbox } from "@/features/review/reviewInbox";
import { inboxRuleOffer } from "@/features/review/ruleFromCorrection";
import { ruleStore } from "@/features/rules/ruleStore";
import type { Countries } from "@/features/settings/countries";
import { editRows, type RowEdit } from "@/features/transactions/rowEdits";
import {
  rowEditStore,
  type WrittenRowsKept,
} from "@/features/transactions/rowEditStore";
import { ignoreReports } from "@/features/monitoring/__fixtures__/fakeReporter";
import { databaseClient } from "./databaseClient";
import { createTestDatabase, OWNER } from "./harness";
import { addRandomRows, addReviewAccounts, DINING } from "./reviewSeed";

const app = vi.hoisted(() => ({
  client: null as unknown,
  countries: null as Countries | null,
}));

vi.mock("@/features/auth/requireSession", () => ({
  requireSession: async () => undefined,
  serverClient: async () => app.client,
}));
vi.mock("@/features/settings/currentCountries", () => ({
  currentCountries: async () => app.countries,
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));

const THIS_MONTH = "2026-11";
const MODES: Countries[] = ["us-and-germany", "us-only"];
const EDITS: RowEdit[] = [
  { type: "income" },
  { type: "transfer" },
  { categoryId: OWNER.categoryId },
  { categoryId: DINING },
];

let db: PGlite;
let client: SupabaseClient;

beforeAll(async () => {
  db = await createTestDatabase();
  await addReviewAccounts(db);
  client = databaseClient(db);
  app.client = client;
}, 60_000);

beforeEach(async () => {
  // The accept goes by today, and a date from another year shows its year.
  vi.useFakeTimers({ now: new Date(`${THIS_MONTH}-15T12:00:00Z`), toFake: ["Date"] });
  await db.exec(`delete from public.transactions; delete from public.rules`);
  await db.exec(`
    insert into public.rules (user_id, match_on, value, type)
      values ('${OWNER.id}', 'descriptionStartsWith', 'ONLINE TRANSFER', 'transfer')
  `);
});

afterEach(() => {
  vi.useRealTimers();
});

/** The offer as it was worked out before: from a read after the writes. */
async function offerReadAfter(ids: string[], edit: RowEdit, countries: Countries) {
  const [source, rules] = await Promise.all([
    readReviewSource(client, THIS_MONTH, countries, { alsoIds: ids }),
    ruleStore(client, ignoreReports).list(),
  ]);
  return rules === null ? null : inboxRuleOffer(source, rules, ids, edit);
}

describe.each(MODES)("an accept's rule offer, with %s", (countries) => {
  it(
    "equals the offer from a read after the writes, for every group of random rows",
    async () => {
      app.countries = countries;
      let offers = 0;
      let accepts = 0;

      for (const seed of [11, 12, 13, 14, 15, 16, 17, 18]) {
        await db.exec(`delete from public.transactions`);
        await addRandomRows(db, seed, 220);
        const source = await readReviewSource(client, THIS_MONTH, countries);
        const groups = buildReviewInbox(source).groups;

        for (const [index, group] of groups.entries()) {
          const ids = group.rows.map(({ id }) => id);
          const edit = EDITS[(index + seed) % EDITS.length];
          const result = await acceptGroupAction(ids, edit);
          if (!result.ok || result.saved !== result.total) continue;
          accepts += 1;

          const expected = await offerReadAfter(ids, edit, countries);
          expect("offer" in result ? result.offer : null, `seed ${seed}, group ${index}`).toEqual(
            expected,
          );
          if (expected !== null) offers += 1;
        }
      }
      expect(accepts).toBeGreaterThan(20);
      expect(offers).toBeGreaterThan(4);
    },
    60_000,
  );

  it(
    "is the same when its reads land after the writes, so confirmed rows come twice",
    async () => {
      app.countries = countries;
      let offers = 0;

      for (const seed of [21, 22, 23, 24, 25, 26]) {
        await db.exec(`delete from public.transactions`);
        await addRandomRows(db, seed, 220);
        const groups = buildReviewInbox(
          await readReviewSource(client, THIS_MONTH, countries),
        ).groups;

        for (const [index, group] of groups.entries()) {
          const ids = group.rows.map(({ id }) => id);
          const edit = EDITS[(index + seed) % EDITS.length];
          const kept: WrittenRowsKept = { columns: REVIEW_COLUMNS, rows: [] };
          const result = await editRows(rowEditStore(client, ignoreReports, kept), ids, edit);
          if (!result.ok || result.saved !== result.total) continue;

          // Started after the writes, as a slow read on a busy server can be.
          const source = await readReviewSourceAround(client, THIS_MONTH, countries).finish(
            (kept.rows as ReviewRow[]).map(fromReviewRow),
          );
          const rules = (await ruleStore(client, ignoreReports).list()) ?? [];
          const expected = await offerReadAfter(ids, edit, countries);
          expect(inboxRuleOffer(source, rules, ids, edit), `seed ${seed}`).toEqual(expected);
          if (expected !== null) offers += 1;
        }
      }
      expect(offers).toBeGreaterThan(2);
    },
    60_000,
  );
});
