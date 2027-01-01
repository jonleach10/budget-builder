import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { readBudgetViews, readOverviewViews } from "@/features/budget/readScreens";
import { importActions, reviewActions } from "@/features/demo/demoActions";
import { statementsUpTo } from "@/features/demo/household";
import { memoryClient } from "@/features/demo/memoryClient";
import { startTables } from "@/features/demo/startDemo";
import { FILES_FIELD } from "@/features/import/uploadLimit";
import * as review from "@/features/review/actions";
import { readReviewInbox } from "@/features/review/readInbox";
import type { ReviewActions } from "@/features/review/ReviewScreen";
import type { RuleOffer } from "@/features/review/ruleFromCorrection";
import type { SortUndo } from "@/features/review/ruleSort";
import * as rules from "@/features/rules/actions";
import type { RuleForm } from "@/features/rules/rules";
import { ruleStore } from "@/features/rules/ruleStore";
import { ROW_SERVER_ACTIONS } from "@/features/transactions/rowServerActions";
import type { DataSource } from "@/lib/dataSource";
import { bothSides, type BothSides } from "./demoRows";

/**
 * The demo's import and Review Inbox. The import's counts are checked here, and what it
 * stores in `demoParity.test.ts`. Each change from the inbox runs through the demo's
 * actions and, on the real schema, through the app's server actions. The inbox, Overview,
 * Budget and every table are compared after it.
 */

const app = vi.hoisted(() => ({
  client: null as unknown,
  /** Throws, so a failure stops the test and nothing is missed. */
  report: (failure: unknown) => {
    throw failure;
  },
}));

vi.mock("@/features/auth/requireSession", () => ({
  requireSession: async () => undefined,
  serverClient: async () => app.client,
}));
vi.mock("@/features/settings/currentCountries", () => ({ currentCountries: async () => "us-and-germany" }));
vi.mock("@/features/monitoring/report", () => ({ reportFrom: () => app.report }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));

const TODAY = "2027-01-31";
const MONTH = "2027-01";

let both: BothSides;
let counts: unknown[];

beforeAll(async () => {
  // The app's actions go by the real day, and the demo by its own.
  vi.useFakeTimers({ now: new Date(`${TODAY}T12:00:00Z`), toFake: ["Date"] });
  vi.spyOn(console, "error").mockImplementation(app.report);
  const tables = await startTables(TODAY);
  const { importStatements } = importActions({
    client: memoryClient(tables),
    today: TODAY,
    changed: async () => {},
    stop: () => {},
  });
  const form = new FormData();
  for (const { name, text } of statementsUpTo(TODAY, TODAY)) form.append(FILES_FIELD, new File([text], name));
  const before = tables.rows.transactions.length;
  const first = await importStatements(form);
  const added = tables.rows.transactions.length - before;
  counts = [before, added, first, await importStatements(form)];
  // Each side gives a new rule, and a new pair, an ID of its own.
  both = await bothSides(tables, { rules: "id", transactions: "transfer_pair_id" });
  app.client = both.real;
}, 60_000);
afterAll(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  return both.close();
});

it("imports the newest days once, and skips everything the second time", () => {
  const [before, added, first, second] = counts as [number, number, unknown, unknown];
  expect(added).toBeGreaterThan(10);
  expect(added).toBeLessThan(60);
  const summary = { possibleDuplicates: 0, ignoredPending: 0 };
  expect(first).toMatchObject({ ok: true, fileCount: 4, summary: { ...summary, newRows: added, skippedRows: before } });
  expect(second).toMatchObject({ ok: true, summary: { ...summary, newRows: 0, skippedRows: before + added } });
});

/** One side of the comparison, with what its steps keep for later ones. */
type Side = {
  client: SupabaseClient;
  actions: ReviewActions;
  ruleId: string;
  undo: SortUndo | null;
  offer: RuleOffer | null;
};

const sideOf = (client: SupabaseClient, actions: ReviewActions): Side => ({
  client,
  actions,
  ruleId: "none yet",
  undo: null,
  offer: null,
});

/** As the Review Inbox page hands them to its screen. */
const APP_ACTIONS: ReviewActions = {
  rows: ROW_SERVER_ACTIONS,
  groups: {
    acceptGroup: review.acceptGroupAction,
    labelGroup: review.labelGroupAction,
    addRuleFromInbox: review.addRuleFromInboxAction,
    sortByRule: review.sortByRuleAction,
    undoRuleSort: review.undoRuleSortAction,
    addRule: rules.addRuleAction,
    editRule: rules.editRuleAction,
  },
  confirmTransfer: review.confirmTransferAction,
};

/** What a visitor sees on the three screens an accept changes. */
async function screensOf({ client }: Side) {
  const source: DataSource = { connect: async () => client, report: app.report };
  const [inbox, overview, budget] = await Promise.all([
    readReviewInbox(source, MONTH, "us-and-germany"),
    readOverviewViews(source, MONTH, MONTH, "us-and-germany"),
    readBudgetViews(source, MONTH, "us-and-germany"),
  ]);
  return { inbox, overview, budget };
}

type Screens = Awaited<ReturnType<typeof screensOf>>;

/** The US month's spending in cents: as Overview shows it, and Budget's for one category. */
function spentOn({ overview, budget }: Screens, category: string): { all: number; category: number } {
  const [us, lines] = [overview.screens.us, budget.screens.us];
  if (us?.status !== "ready" || lines?.status !== "ready") throw new Error("A screen can't be built.");
  const line = lines.lines.find(({ name }) => name === category);
  if (line === undefined) throw new Error(`Budget has no ${category}.`);
  return { all: Number(us.spent.replace(/[$,.]/g, "")), category: line.figures.spent };
}

type Step = [name: string, run: (side: Side) => Promise<unknown>];

/** The rows the steps change, as they are after the import. */
function sampleRows({ inbox }: Screens) {
  const { categories, transactions } = both.tables.rows;
  const group = (name: string) => {
    const found = inbox?.groups.find((one) => one.name.startsWith(name));
    if (found === undefined) throw new Error(`The sample data has no ${name} to review.`);
    return found.rows.map(({ id }) => id);
  };
  const paired = transactions.find((row) => row.transfer_pair_id !== null)?.transfer_pair_id;
  return {
    outfitters: group("PINE RIDGE"),
    bistro: group("HARBOR LANE"),
    pets: group("SUNNY SIDE"),
    pair: transactions.filter((row) => row.transfer_pair_id === paired).map(({ id }) => id as string),
    moved: inbox?.transfers[0]?.rows.map(({ id }) => id) ?? [],
    twice: inbox?.duplicates[0]?.id ?? "",
    paidBack: inbox?.waiting.rows[0]?.id ?? "",
    dinner: transactions.find(({ description }) => description === "LUCKY FORK NOODLES")?.id as string,
    category: (name: string) => categories.find((row) => row.name === name)?.id as string,
  };
}

/** Adds a rule as the dialog does, and keeps its ID and what Undo needs. */
async function addRuleOn(side: Side, form: RuleForm, sourceId: string, alsoSort: boolean) {
  const saved = await side.actions.groups.addRuleFromInbox(form, sourceId, alsoSort);
  if (!saved.ok || saved.outcome.undo === null) throw new Error(JSON.stringify(saved));
  side.undo = saved.outcome.undo;
  side.ruleId = saved.outcome.undo.ruleId;
  return saved;
}

const ACCEPTED = "a group accepted with a category";

function stepsOn({ outfitters, bistro, pets, pair, moved, twice, paidBack, dinner, category }: ReturnType<typeof sampleRows>): Step[] {
  const petRule = { matchOn: "descriptionStartsWith", value: "SUNNY SIDE PET SUPPLY", type: "spending", categoryId: category("Shopping") };
  return [
    ["one label for a group", ({ actions }) => actions.groups.labelGroup(bistro, "Dinner out")],
    [ACCEPTED, ({ actions }) => actions.groups.acceptGroup(outfitters, { categoryId: category("Shopping") })],
    ["a rule from the inbox that sorts the rest", (side) => addRuleOn(side, petRule, pets[0], true)],
    ["the same rule again, refused", ({ actions }) => actions.groups.addRule(petRule)],
    ["the sort undone, with its rule", ({ actions, undo }) => actions.groups.undoRuleSort(undo as SortUndo)],
    ["a rule that sorts nothing by itself", async (side) => {
      const added = await side.actions.groups.addRule(petRule);
      const stored = await ruleStore(side.client, app.report).list();
      side.ruleId = stored?.find(({ value }) => value === petRule.value)?.id as string;
      return added;
    }],
    ["its category changed", ({ actions, ruleId }) => actions.groups.editRule(ruleId, { ...petRule, categoryId: category("Health") })],
    ["rows sorted by a stored rule", ({ actions, ruleId }) => actions.groups.sortByRule(ruleId, false)],
    ["two rows that can't be a transfer", ({ actions }) => actions.confirmTransfer(bistro.slice(0, 2))],
    ["a group accepted with a type, which offers a rule", async (side) => {
      const accepted = await side.actions.groups.acceptGroup(bistro, { type: "personal" });
      if (!("offer" in accepted)) throw new Error(JSON.stringify(accepted));
      side.offer = accepted.offer;
      return accepted;
    }],
    ["the offered rule added", (side) => addRuleOn(side, (side.offer as RuleOffer).form, bistro[0], false)],
    ["a possible transfer confirmed", ({ actions }) => actions.confirmTransfer(moved)],
    ["a possible duplicate dismissed", ({ actions }) => actions.rows.editRow(twice, { possibleDuplicate: false })],
    ["money back linked to a dinner", ({ actions }) =>
      actions.rows.saveReimbursement(paidBack, { links: [{ paymentId: dinner, amountMinor: 2_000, countedMinor: 2_000 }] })],
    ["a pair taken apart", async ({ actions }) => [
      await actions.rows.editRow(pair[0], { type: "personal" }),
      await actions.rows.editRow(pair[0], { type: "transfer" }),
    ]],
    ["the pair confirmed again", ({ actions }) => actions.confirmTransfer(pair)],
  ];
}

it("does from the inbox what the app does on the database, step by step", { timeout: 60_000 }, async () => {
  const demo = reviewActions({ client: both.demo, today: TODAY, changed: async () => {}, stop: () => {} });
  const sides = [sideOf(both.demo, demo), sideOf(both.real, APP_ACTIONS)] as const;
  const start = await screensOf(sides[0]);
  const rows = sampleRows(start);
  const plain = (result: unknown, { ruleId }: Side) => JSON.stringify(result).replaceAll(ruleId, "the rule");

  const after = new Map<string, Screens>();
  for (const [name, run] of stepsOn(rows)) {
    const [inDemo, inReal] = [await run(sides[0]), await run(sides[1])];
    expect(plain(inDemo, sides[0]), name).toBe(plain(inReal, sides[1]));
    const screens = await screensOf(sides[0]);
    expect(screens, name).toEqual(await screensOf(sides[1]));
    await both.expectTheSame(name);
    after.set(name, screens);
  }

  // A group that's accepted moves into the month's totals, every row of it, and nothing else does.
  const ofGroup = both.tables.rows.transactions.filter(({ id }) => rows.outfitters.includes(id as string));
  const total = -ofGroup.reduce((sum, row) => sum + (row.amount_minor as number), 0);
  const [before, then] = [start, after.get(ACCEPTED) as Screens].map((screens) => spentOn(screens, "Shopping"));
  expect(ofGroup.length).toBe(3);
  expect(then).toEqual({ all: before.all + total, category: before.category + total });
  // A label, two accepts, a sort and the three other tabs' rows each change what the inbox shows. Undo brings an earlier one back.
  expect(new Set([...after.values()].map(({ inbox }) => JSON.stringify(inbox))).size).toBe(8);
});
