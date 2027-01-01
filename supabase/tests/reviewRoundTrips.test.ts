import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  readAccounts,
  readCategories,
  readPairingAccounts,
} from "@/features/budget/readScreens";
import { readStoredTransactions } from "@/features/import/storedTransactions";
import { acceptGroupAction, sortByRuleAction, undoRuleSortAction } from "@/features/review/actions";
import { loadReviewInbox } from "@/features/review/loadReviewInbox";
import { readReviewSource } from "@/features/review/readInbox";
import { buildReviewInbox } from "@/features/review/reviewInbox";
import type { Countries } from "@/features/settings/countries";
import { databaseClient } from "./databaseClient";
import { createTestDatabase } from "./harness";
import { recordingClient } from "./recordingClient";
import { addRandomRows, addReviewAccounts } from "./reviewSeed";

const app = vi.hoisted(() => ({
  client: null as unknown,
  countries: (): Promise<Countries | null> => Promise.resolve(null),
}));

// The session check is an Auth call, not a database one, so it isn't counted here.
vi.mock("@/features/auth/requireSession", () => ({
  requireSession: async () => undefined,
  serverClient: async () => app.client,
}));
vi.mock("@/features/settings/currentCountries", () => ({
  currentCountries: () => app.countries(),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));

const THIS_MONTH = "2026-11";
const OWNER_CATEGORY = "00000000-0000-4000-8000-0000000000a2";
/** About the owner's real row count. */
const ROWS = 488;

let db: PGlite;
let recorder: ReturnType<typeof recordingClient>;

beforeAll(async () => {
  db = await createTestDatabase();
  await addReviewAccounts(db);
}, 60_000);

beforeEach(async () => {
  await db.exec(`delete from public.transactions; delete from public.rules`);
  await addRandomRows(db, 42, ROWS);
});

function useCountries(countries: Countries) {
  recorder = recordingClient(databaseClient(db));
  app.client = recorder.client;
  // The settings read, which the real app makes through the same client.
  app.countries = () => recorder.simulate("settings", countries);
}

/**
 * A page asked for ahead, past the first. The test client ignores a range, so
 * it answers one with every row, where the server sends none below 1,000 rows.
 */
function isLaterPage({ calls }: { calls: string[] }): boolean {
  return calls.some((call) => call.startsWith("range(") && !call.startsWith("range(0,"));
}

function summary() {
  const transactions = recorder.requests.filter(
    (request) => request.table === "transactions" && !isLaterPage(request),
  );
  return {
    rounds: recorder.rounds(),
    requests: recorder.requests.length,
    rowsRead: transactions.reduce((total, { rows }) => total + rows, 0),
  };
}

/** Review's read before this change: the settings, then every row and column. */
async function readAsBefore(countries: Countries) {
  await app.countries();
  return Promise.all([
    readStoredTransactions(recorder.client),
    readAccounts(recorder.client),
    readPairingAccounts(recorder.client),
    readCategories(recorder.client),
  ]).then(() => countries);
}

describe.each<Countries>(["us-and-germany", "us-only"])("round trips, with %s", (countries) => {
  it("a Review load or tab switch reads in one round, where it took two", async () => {
    useCountries(countries);
    await readAsBefore(countries);
    const before = summary();

    useCountries(countries);
    const inbox = await loadReviewInbox(THIS_MONTH, app.countries());
    const after = summary();

    expect(inbox).not.toBeNull();
    // Before: the settings, then every row with the accounts and categories.
    expect(before).toMatchObject({ rounds: 2, requests: 5 });
    // After: the settings, open rows (five pages, four of them asked for
    // ahead, so up to 4,999 take one round), confirmed rows (three pages, two
    // of them asked for ahead, so up to 2,999 take one round), reimbursements,
    // their links, accounts, formats and categories, all at once.
    expect(after).toMatchObject({ rounds: 1, requests: 14 });
    expect(after.rowsRead).toBeLessThan(before.rowsRead);
  });

  it("an accept reads its offer alongside its writes, so it takes no round of its own", async () => {
    useCountries(countries);
    const source = await readReviewSource(recorder.client, THIS_MONTH, countries);
    const group = buildReviewInbox(source).groups.find(({ count }) => count > 1);
    const ids = (group?.rows ?? []).map(({ id }) => id);
    expect(ids.length).toBeGreaterThan(1);

    useCountries(countries);
    const result = await acceptGroupAction(ids, { categoryId: OWNER_CATEGORY });
    const isWrite = ({ calls }: { calls: string[] }) =>
      calls.some((call) => call.startsWith("update("));
    const writes = recorder.requests.filter(isWrite);
    const writeRounds = Math.max(...writes.map(({ round }) => round));

    expect(result).toMatchObject({ ok: true, saved: ids.length });
    // One write for spending rows and rows with no type together (it was one
    // each, in 2 rounds), and it gives back the rows it wrote, so nothing is
    // read after it.
    expect(writes).toHaveLength(1);
    expect(writeRounds).toBe(1);
    expect(recorder.rounds()).toBe(1);
    // Round 1, beside the write: the settings, open rows (five pages),
    // confirmed rows (three pages), accounts, formats, categories and rules.
    // No read by ID.
    const reads = recorder.requests.filter((request) => !isWrite(request));
    expect(reads.every(({ round }) => round === 1)).toBe(true);
    expect(reads.some(({ calls }) => calls.some((call) => call.startsWith("in(")))).toBe(false);
    expect(summary()).toMatchObject({ rounds: 1, requests: 14 });
  });

  it("an accept giving a type also reads nothing after its writes, where it took a round", async () => {
    useCountries(countries);
    const source = await readReviewSource(recorder.client, THIS_MONTH, countries);
    const group = buildReviewInbox(source).groups.find(({ count }) => count > 1);
    const ids = (group?.rows ?? []).map(({ id }) => id);
    expect(ids.length).toBeGreaterThan(1);

    useCountries(countries);
    const result = await acceptGroupAction(ids, { type: "income" });
    const writes = recorder.requests.filter(({ calls }) =>
      calls.some((call) => call.startsWith("update(")),
    );
    const writeRounds = Math.max(...writes.map(({ round }) => round));
    const offerRounds = recorder.rounds() - writeRounds;

    expect(result).toMatchObject({ ok: true, saved: ids.length });
    // One write for both kinds of row in review, where it was one each.
    expect(writes).toHaveLength(1);
    expect(writeRounds).toBe(1);
    // Before: then one round of the settings, open rows, the accepted rows by
    // ID, confirmed rows, accounts, formats, categories and rules (3 rounds).
    // Now those run beside the write, and the write gives back the rows. Open
    // rows are five pages.
    expect(offerRounds).toBe(0);
    expect(summary()).toMatchObject({ rounds: 1, requests: 14 });
  });

  it("a rule's sort and its undo read in one round each before writing", async () => {
    await db.exec(`
      insert into public.rules (user_id, match_on, value, type)
        values ('00000000-0000-4000-8000-00000000000a', 'descriptionStartsWith', 'ONLINE TRANSFER', 'transfer')
    `);
    const [{ id: ruleId }] = (
      await db.query<{ id: string }>(`select id from public.rules where value = 'ONLINE TRANSFER'`)
    ).rows;

    const isWrite = ({ calls }: { calls: string[] }) =>
      calls.some((call) => call.startsWith("update("));

    useCountries(countries);
    const sorted = await sortByRuleAction(ruleId, false);
    expect(sorted.undo?.fromNoType.length).toBeGreaterThan(0);
    // Round 1: the rules, the settings, open rows (five pages), accounts,
    // formats and categories; no confirmed rows. Round 2: the write.
    expect(recorder.requests.filter(({ round }) => round === 1).some(isWrite)).toBe(false);
    expect(recorder.requests.filter(({ round }) => round === 2).every(isWrite)).toBe(true);
    expect(summary()).toMatchObject({ rounds: 2, requests: 11 });

    useCountries(countries);
    await undoRuleSortAction(sorted.undo as NonNullable<typeof sorted.undo>);
    // Round 1: the rules, the settings, the sorted rows by ID and the accounts.
    expect(recorder.requests.filter(({ round }) => round === 1).some(isWrite)).toBe(false);
    expect(summary()).toMatchObject({ rounds: 2, requests: 5 });
  });
});
