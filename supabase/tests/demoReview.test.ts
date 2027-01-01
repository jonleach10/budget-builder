import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, expect, it } from "vitest";
import { importActions } from "@/features/demo/demoActions";
import { statementsUpTo } from "@/features/demo/household";
import { memoryClient } from "@/features/demo/memoryClient";
import { startTables } from "@/features/demo/startDemo";
import { FILES_FIELD } from "@/features/import/uploadLimit";
import { confirmTransfer } from "@/features/review/confirmTransfer";
import { labelGroup } from "@/features/review/groupLabel";
import { readReviewInbox } from "@/features/review/readInbox";
import { acceptGroup, ruleSortDeps, type ReviewContext } from "@/features/review/reviewChanges";
import { saveRuleFromInbox, sortByRule, undoRuleSort, type SortUndo } from "@/features/review/ruleSort";
import { transferStore } from "@/features/review/transferStore";
import { addRule, editRule } from "@/features/rules/ruleChanges";
import { ruleStore } from "@/features/rules/ruleStore";
import { editRow } from "@/features/transactions/rowEdits";
import { rowEditStore } from "@/features/transactions/rowEditStore";
import { bothSides, type BothSides } from "./demoRows";

/**
 * The demo's import and Review Inbox. The import's counts are checked here, and what it
 * stores in `demoParity.test.ts`. Each change from the inbox runs on the demo and on the
 * real schema, and the inbox and every table are compared after it.
 */

const TODAY = "2027-01-31";
const MONTH = "2027-01";
const PAIR = "00000000-0000-4000-8000-0000000fa1e5";

/** As a failure would stop the test, so nothing is missed. */
const report = (failure: unknown) => {
  throw failure;
};

let both: BothSides;
let counts: unknown[];

beforeAll(async () => {
  const tables = await startTables(TODAY);
  const { importStatements } = importActions({
    client: memoryClient(tables),
    today: TODAY,
    changed: async () => {},
  });
  const form = new FormData();
  for (const { name, text } of statementsUpTo(TODAY, TODAY)) form.append(FILES_FIELD, new File([text], name));
  const before = tables.rows.transactions.length;
  const first = await importStatements(form);
  const added = tables.rows.transactions.length - before;
  counts = [before, added, first, await importStatements(form)];
  // Each side gives a rule that's added an ID of its own.
  both = await bothSides(tables, { rules: "id" });
}, 60_000);
afterAll(() => both.close());

it("imports the newest days once, and skips everything the second time", () => {
  const [before, added, first, second] = counts as [number, number, unknown, unknown];
  expect(added).toBeGreaterThan(10);
  expect(added).toBeLessThan(60);
  const summary = { possibleDuplicates: 0, ignoredPending: 0 };
  expect(first).toMatchObject({ ok: true, fileCount: 4, summary: { ...summary, newRows: added, skippedRows: before } });
  expect(second).toMatchObject({ ok: true, summary: { ...summary, newRows: 0, skippedRows: before + added } });
});

/** One side of the comparison, with the rule it added and what Undo needs. */
type Side = { client: SupabaseClient; context: ReviewContext; ruleId: string; undo: SortUndo | null };

const sideOf = (client: SupabaseClient): Side => ({
  client,
  context: { client, report, thisMonth: MONTH, countries: () => "us-and-germany" },
  ruleId: "none yet",
  undo: null,
});

const inboxOf = ({ client }: Side) =>
  readReviewInbox({ connect: async () => client, report }, MONTH, "us-and-germany");

it("does from the inbox what the database does, step by step", { timeout: 60_000 }, async () => {
  const sides = [sideOf(both.demo), sideOf(both.real)] as const;
  const start = await inboxOf(sides[0]);
  const group = (name: string) => {
    const found = start?.groups.find((one) => one.name.startsWith(name));
    if (found === undefined) throw new Error(`The sample data has no ${name} to review.`);
    return found.rows.map(({ id }) => id);
  };
  const category = (name: string) => both.tables.rows.categories.find((row) => row.name === name)?.id as string;
  const [outfitters, bistro, pets] = ["PINE RIDGE", "HARBOR LANE", "SUNNY SIDE"].map(group);
  const pair = both.tables.rows.transactions.filter(
    (row, _, all) => row.transfer_pair_id !== null && row.transfer_pair_id === all.find((one) => one.transfer_pair_id !== null)?.transfer_pair_id,
  ).map(({ id }) => id as string);
  const petRule = { matchOn: "descriptionStartsWith", value: "SUNNY SIDE PET SUPPLY", type: "spending", categoryId: category("Shopping") };
  const sort = (side: Side) => ruleSortDeps(side.context);
  const rows = (side: Side) => rowEditStore(side.client, report);

  const steps: [name: string, run: (side: Side) => Promise<unknown>][] = [
    ["one label for a group", (side) => labelGroup(rows(side), bistro, "Dinner out")],
    ["a group accepted", (side) => acceptGroup(side.context, outfitters, { type: "spending", categoryId: category("Shopping") })],
    ["a rule from the inbox that sorts the rest", async (side) => {
      const saved = await saveRuleFromInbox(sort(side), petRule, pets[0], true);
      if (!saved.ok || saved.outcome.undo === null) throw new Error(JSON.stringify(saved));
      side.undo = saved.outcome.undo;
      side.ruleId = saved.outcome.undo.ruleId;
      return saved;
    }],
    ["the same rule again, refused", (side) => addRule(ruleStore(side.client, report), petRule)],
    ["the sort undone, with its rule", (side) => undoRuleSort(sort(side), side.undo as SortUndo)],
    ["a rule that sorts nothing by itself", async (side) => {
      const added = await addRule(ruleStore(side.client, report), petRule);
      side.ruleId = (await ruleStore(side.client, report).list())?.find(({ value }) => value === petRule.value)?.id as string;
      return added;
    }],
    ["its category changed", (side) => editRule(ruleStore(side.client, report), side.ruleId, { ...petRule, categoryId: category("Health") })],
    ["rows sorted by a stored rule", (side) => sortByRule(sort(side), side.ruleId, false)],
    ["two rows that can't be a transfer", (side) => confirmTransfer(transferStore(side.client, report), bistro.slice(0, 2), () => PAIR)],
    ["a pair taken apart", async (side) => [
      await editRow(rows(side), pair[0], { type: "personal" }),
      await editRow(rows(side), pair[0], { type: "transfer" }),
    ]],
    ["the pair confirmed again", (side) => confirmTransfer(transferStore(side.client, report), pair, () => PAIR)],
  ];

  const inboxes = new Set<string>();
  for (const [name, run] of steps) {
    const [inDemo, inReal] = [await run(sides[0]), await run(sides[1])];
    const plain = (result: unknown, { ruleId }: Side) => JSON.stringify(result).replaceAll(ruleId, "the rule");
    expect(plain(inDemo, sides[0]), name).toBe(plain(inReal, sides[1]));

    const inbox = await inboxOf(sides[0]);
    expect(inbox, name).not.toBeNull();
    expect(inbox, name).toEqual(await inboxOf(sides[1]));
    inboxes.add(JSON.stringify(inbox));
    await both.expectTheSame(name);
  }
  // A label, an accept and a sort each change what's shown, and Undo brings an earlier one back.
  expect(inboxes.size).toBe(4);
});
