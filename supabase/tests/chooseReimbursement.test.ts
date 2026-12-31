import type { PGlite } from "@electric-sql/pglite";
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { loadBudgetViews, loadOverviewViews } from "@/features/budget/loadScreens";
import { expectReports } from "@/features/monitoring/__fixtures__/expectReports";
import { takeReports } from "@/features/monitoring/__fixtures__/reportsByRoute";
import {
  loadPaymentsAction,
  saveReimbursementAction,
} from "@/features/reimbursements/actions";
import {
  chosenPayments,
  type PaymentChoice,
  type PaymentsToChoose,
} from "@/features/reimbursements/choosePayments";
import type { Countries } from "@/features/settings/countries";
import { editRowAction } from "@/features/transactions/actions";
import type { RowEdit } from "@/features/transactions/rowEdits";
import { databaseClient } from "./databaseClient";
import { createTestDatabase, insertTransaction, OTHER, OWNER } from "./harness";
import { recordingClient } from "./recordingClient";

/**
 * Choose Payment and Edit Row through the app's own actions, on the real function
 * and its rules, and what every total says after each change.
 */

const app = vi.hoisted(() => ({
  client: null as unknown as SupabaseClient,
  countries: "us-and-germany" as Countries,
}));

vi.mock("@/features/auth/requireSession", () => ({
  requireSession: async () => undefined,
  serverClient: async () => app.client,
}));
vi.mock("@/features/settings/currentCountries", () => ({
  currentCountries: async () => app.countries,
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/features/monitoring/report", () => import("@/features/monitoring/__fixtures__/reportsByRoute"));

const id = (last: string) => `00000000-0000-4000-8000-0000000000${last}`;
const [DINNER, HOTEL, FRIEND, SECOND, NOT_MINE] = [id("c1"), id("c2"), id("d1"), id("d2"), id("f1")];
const [GIRO, TRAVEL, PAIR] = [id("a9"), id("a8"), id("e1")];

let db: PGlite;

beforeAll(async () => {
  db = await createTestDatabase();
  await db.exec(`
    insert into public.accounts (id, user_id, name, last_four, format, currency, country)
      values ('${GIRO}', '${OWNER.id}', 'Girokonto', '3333', 'commerzbank', 'EUR', 'DE');
    insert into public.categories (id, user_id, name) values ('${TRAVEL}', '${OWNER.id}', 'Travel');
    ${insertTransaction(OTHER, "not-mine", { id: `'${NOT_MINE}'`, type: "'spending'" })}`);
}, 60_000);

/** Spec 4.4 (h): $200.00 on October 28, and $100.00 back on November 3. A second friend sends $150.00. */
beforeEach(async () => {
  const money = (minor: number) => ({ amount_minor: `${minor}`, base_amount_minor: `${minor}` });
  const spending = { type: "'spending'", category_id: `'${OWNER.categoryId}'`, category_source: "'manual'" };
  await db.exec(`
    delete from public.transactions where user_id = '${OWNER.id}';
    ${insertTransaction(OWNER, "dinner", { id: `'${DINNER}'`, posted_on: "'2026-10-28'", ...money(-20000), ...spending })};
    ${insertTransaction(OWNER, "hotel", {
      id: `'${HOTEL}'`,
      account_id: `'${GIRO}'`,
      posted_on: "'2026-09-10'",
      currency: "'EUR'",
      amount_minor: "-20000",
      base_amount_minor: "-21600",
      base_rate: "'1.08'",
      ...spending,
    })};
    ${insertTransaction(OWNER, "friend", { id: `'${FRIEND}'`, posted_on: "'2026-11-03'", ...money(10000) })};
    ${insertTransaction(OWNER, "second", { id: `'${SECOND}'`, posted_on: "'2026-11-05'", ...money(15000), type: "'income'" })}`);
  app.client = databaseClient(db);
  app.countries = "us-and-germany";
  takeReports();
});

async function load(row = FRIEND): Promise<PaymentsToChoose> {
  const result = await loadPaymentsAction(row);
  if (!result.ok) throw new Error(result.message);
  return result.payments;
}

/** Opens Choose Payment for a row and saves what it holds, as the owner would. */
async function choose(row: string, change?: (start: PaymentChoice) => PaymentChoice) {
  const data = await load(row);
  const { links } = chosenPayments(data, change === undefined ? data.start : change(data.start));
  if (links === null) throw new Error("The parts can't be saved.");
  return saveReimbursementAction(row, { links });
}

const only = (...selected: string[]) => (): PaymentChoice => ({ selected, typed: {} });

async function edit(row: string, change: RowEdit): Promise<void> {
  expect(await editRowAction(row, change)).toEqual({ ok: true });
}

/** October's spending and November's income, less the second friend's $150.00 while it's Income. */
async function figures() {
  const month = async (name: string) => {
    const screen = (await loadOverviewViews(name, "2026-11")).screens.us;
    if (screen?.status !== "ready") throw new Error("Expected a ready screen.");
    return screen;
  };
  return {
    spent: (await month("2026-10")).spent,
    income: (await month("2026-11")).income,
  };
}

async function stored(row: string) {
  const { rows } = await db.query<Record<string, unknown>>(
    `select type, category_id, note, hidden, transfer_pair_id from public.transactions where id = $1`,
    [row],
  );
  return rows[0];
}

async function storedLinks() {
  const { rows } = await db.query<{ link: string }>(
    `select concat_ws(' ', payment_id, amount_minor, counted_minor) as link
     from public.reimbursement_links order by payment_id`,
  );
  return rows.map(({ link }) => link);
}

const UNLINKED = { spent: "$200.00", income: "$250.00" };
const LINKED = { spent: "$100.00", income: "$150.00" };

describe("the owner's example", () => {
  it("goes from a row with no type to a dinner that counts $100.00", async () => {
    expect(await figures()).toEqual({ spent: "$200.00", income: "$150.00" });

    expect(await saveReimbursementAction(FRIEND, { links: [] })).toEqual({ ok: true });
    expect(await figures()).toEqual(UNLINKED);

    expect(await choose(FRIEND, only(DINNER))).toEqual({ ok: true });
    expect(await figures()).toEqual(LINKED);
    expect(await storedLinks()).toEqual([`${DINNER} 10000 10000`]);
  });

  it("opens again with the payment it has, and clearing it leaves the row waiting", async () => {
    await choose(FRIEND, only(DINNER));

    expect((await load()).start).toEqual({ selected: [DINNER], typed: {} });
    await choose(FRIEND, only());
    expect(await storedLinks()).toEqual([]);
    expect(await figures()).toEqual(UNLINKED);
  });

  it("shares one reimbursement over two currencies, and the function takes the parts", async () => {
    expect(await choose(SECOND, only(DINNER, HOTEL))).toEqual({ ok: true });

    // By value, 200.00 to 216.00: $72.12 and $77.88, which is €72.11 at 1.08.
    expect(await storedLinks()).toEqual([`${DINNER} 7212 7212`, `${HOTEL} 7788 7211`]);
  });
});

/** Every row of spec 4.4 (h). A payment in a trip follows with A5, which adds trips to a row. */
describe("a linked row that changes", () => {
  beforeEach(async () => {
    await choose(FRIEND, only(DINNER));
  });

  it("takes what counts to the payment's new category", async () => {
    await edit(DINNER, { categoryId: TRAVEL });

    const budget = (await loadBudgetViews("2026-10")).screens.us;
    if (budget?.status !== "ready") throw new Error("Expected a ready screen.");
    expect(Object.fromEntries(budget.lines.map(({ name, spent }) => [name, spent]))).toEqual({
      Groceries: "$0.00",
      Travel: "$100.00",
    });
  });

  it("is ignored while the payment is Personal, and counts again as Spending", async () => {
    await edit(DINNER, { type: "personal" });
    expect(await figures()).toEqual({ spent: "$0.00", income: "$250.00" });

    await edit(DINNER, { type: "spending", categoryId: OWNER.categoryId });
    expect(await figures()).toEqual(LINKED);
  });

  it("is ignored while the payment is hidden, and counts again once it's shown", async () => {
    await edit(DINNER, { hidden: true });
    expect(await figures()).toEqual({ spent: "$0.00", income: "$250.00" });

    await edit(DINNER, { hidden: false });
    expect(await figures()).toEqual(LINKED);
  });

  it("is ignored while the money back is Income, and Choose Payment brings it back", async () => {
    await edit(FRIEND, { type: "income" });
    expect(await figures()).toEqual(UNLINKED);

    expect((await load()).start.selected).toEqual([DINNER]);
    expect(await choose(FRIEND)).toEqual({ ok: true });
    expect(await figures()).toEqual(LINKED);
  });

  it("can't come back by a plain edit, which leaves the row as it is", async () => {
    await edit(FRIEND, { type: "income" });

    expect(await editRowAction(FRIEND, { type: "reimbursement" })).toMatchObject({ ok: false });
    expect(await stored(FRIEND)).toMatchObject({ type: "income" });
  });

  it("still holds its part while the money back is hidden, and counts again once it's shown", async () => {
    await edit(FRIEND, { hidden: true });
    expect(await figures()).toEqual({ spent: "$200.00", income: "$150.00" });

    // $100.00 of the dinner is left for a second friend, who sent $150.00.
    const room = (await load(SECOND)).payments.find((payment) => payment.id === DINNER)?.room;
    expect(room).toEqual({ minor: 10000, currency: "USD" });
    await choose(SECOND, only(DINNER));
    expect(await figures()).toEqual({ spent: "$100.00", income: "$50.00" });

    await edit(FRIEND, { hidden: false });
    expect(await figures()).toEqual({ spent: "$0.00", income: "$50.00" });
  });

  it("takes what's left when its payment was filled while it was Income", async () => {
    await edit(FRIEND, { type: "income" });
    await choose(SECOND, only(DINNER));

    await choose(FRIEND);

    expect(await figures()).toEqual({ spent: "$0.00", income: "$50.00" });
  });

  it.each([
    ["the payment", DINNER, { spent: "$0.00", income: "$250.00" }],
    ["the money back", FRIEND, { spent: "$200.00", income: "$150.00" }],
  ])("loses its link when %s is deleted", async (_name, row, after) => {
    await db.query("delete from public.transactions where id = $1", [row]);

    expect(await storedLinks()).toEqual([]);
    expect(await figures()).toEqual(after);
  });

  it("drops an ignored link when the owner saves the payments again", async () => {
    await edit(DINNER, { hidden: true });

    expect(await choose(FRIEND)).toEqual({ ok: true });
    expect(await storedLinks()).toEqual([]);
  });
});

describe("a save the database refuses", () => {
  const link = (paymentId: string, amountMinor = 10000) => ({
    paymentId,
    amountMinor,
    countedMinor: amountMinor,
  });

  it.each<[string, () => Promise<unknown>, string]>([
    ["a payment another tab has filled", () => choose(SECOND, only(DINNER)), "The parts add up to more than the payment or the reimbursement."],
    ["a payment hidden since", () => edit(DINNER, { hidden: true }), "A selected payment is hidden, deleted or no longer Spending."],
    ["a payment deleted since", () => db.query("delete from public.transactions where id = $1", [DINNER]), "A selected payment is hidden, deleted or no longer Spending."],
    ["the row hidden since", () => edit(FRIEND, { hidden: true }), "because it was hidden or made part of a transfer since"],
  ])("says so for %s, stores nothing, and isn't reported", async (_name, meanwhile, text) => {
    await meanwhile();
    const before = await storedLinks();

    const result = await saveReimbursementAction(FRIEND, { links: [link(DINNER)] });

    expect(result).toMatchObject({ ok: false, message: expect.stringContaining(text) });
    expect(await storedLinks()).toEqual(before);
    expect((await stored(FRIEND)).type).toBeNull();
    expectReports(takeReports().reported, []);
  });

  it("says so for a row split since, and its parts stay", async () => {
    const half = { amount_minor: 5000, type: "personal" };
    const split = await app.client.rpc("set_split", { p_transaction_id: FRIEND, p_parts: [half, half] });
    expect(split.error).toBeNull();

    expect(await saveReimbursementAction(FRIEND, { links: [link(DINNER)] })).toEqual({
      ok: false,
      message:
        "This row wasn't saved as a reimbursement, because it's split into parts. You can see them on Transactions.",
    });
    expect((await stored(FRIEND)).type).toBe("split");
    expect(await storedLinks()).toEqual([]);
    expectReports(takeReports().reported, []);
  });

  it("refuses another user's payment, and more than the reimbursement", async () => {
    for (const links of [[link(NOT_MINE, 1250)], [link(DINNER, 10001)]]) {
      expect(await saveReimbursementAction(FRIEND, { links })).toMatchObject({ ok: false });
    }
    expect(await storedLinks()).toEqual([]);
  });

  it("is reported, by name alone, when the app got the two amounts wrong", async () => {
    const links = [{ paymentId: HOTEL, amountMinor: 10000, countedMinor: 10000 }];

    expect(await saveReimbursementAction(FRIEND, { links, edit: { label: "Sam" } })).toEqual({
      ok: false,
      message: "The reimbursement wasn't saved. Try again. The row's label was saved.",
    });
    expectReports(takeReports().reported, ["set-reimbursement"]);
  });
});

describe("what else Edit Row changed", () => {
  const links = [{ paymentId: DINNER, amountMinor: 10000, countedMinor: 10000 }];
  const shown = { type: null, categoryId: null, paired: false };

  it("goes with it: the label first, and hiding last", async () => {
    const save = { links, edit: { label: "Sam", hidden: true }, shown };

    expect(await saveReimbursementAction(FRIEND, save)).toEqual({ ok: true });
    expect(await stored(FRIEND)).toMatchObject({ type: "reimbursement", note: "Sam", hidden: true });
    expect(await storedLinks()).toHaveLength(1);
  });

  it("shows a hidden row before it becomes a reimbursement", async () => {
    await edit(FRIEND, { hidden: true });

    expect(await saveReimbursementAction(FRIEND, { links, edit: { hidden: false }, shown })).toEqual({ ok: true });
    expect(await stored(FRIEND)).toMatchObject({ type: "reimbursement", hidden: false });
  });

  it("takes a row out of its transfer pair first, and sends the other one back to review", async () => {
    await db.exec(`update public.transactions set type = 'transfer', transfer_pair_id = '${PAIR}'
      where id in ('${FRIEND}', '${SECOND}')`);

    const save = { links, shown: { type: "transfer", categoryId: null, paired: true } } as const;
    expect(await saveReimbursementAction(FRIEND, save)).toEqual({ ok: true });
    expect(await stored(FRIEND)).toMatchObject({ type: "reimbursement", transfer_pair_id: null });
    expect(await stored(SECOND)).toMatchObject({ type: null, transfer_pair_id: null });
  });

  // As after a lost reply, when the row on screen is still the old one.
  it.each<[string, Parameters<typeof saveReimbursementAction>[1]]>([
    ["with a label", { links, edit: { label: "Sam" }, shown }],
    ["that also hides the row", { links, edit: { hidden: true }, shown }],
    ["with no payment chosen", { links: null, edit: { hidden: true }, shown }],
  ])("works again when the same save is sent twice, %s", async (_name, save) => {
    expect(await saveReimbursementAction(FRIEND, save)).toEqual({ ok: true });
    const first = [await stored(FRIEND), await storedLinks()];

    expect(await saveReimbursementAction(FRIEND, save)).toEqual({ ok: true });
    expect([await stored(FRIEND), await storedLinks()]).toEqual(first);
    expect(first[0]).toMatchObject({ type: "reimbursement", hidden: save.edit?.hidden ?? false });
  });

  it("makes a hidden row a reimbursement and leaves it hidden", async () => {
    await edit(FRIEND, { hidden: true });

    expect(await saveReimbursementAction(FRIEND, { links, edit: { hidden: true }, shown })).toEqual({ ok: true });
    expect(await stored(FRIEND)).toMatchObject({ type: "reimbursement", hidden: true });
    expect(await storedLinks()).toEqual([`${DINNER} 10000 10000`]);
  });

  it("says what was saved when the function refuses, and that the row is showing now", async () => {
    await edit(FRIEND, { hidden: true });
    await edit(DINNER, { hidden: true });

    const refused = await saveReimbursementAction(FRIEND, {
      links,
      edit: { label: "Sam", hidden: true },
      shown,
    });

    expect(refused).toMatchObject({
      message: expect.stringMatching(
        /then try again\. The row's label was saved\. The row is showing now\.$/,
      ),
    });
    expect(await stored(FRIEND)).toMatchObject({ type: null, note: "Sam", hidden: false });
  });

  it("says so when only hiding the row fails, which leaves it showing", async () => {
    // Refuses to hide the row, as a fault between two writes would.
    await db.exec(`
      create function public.refuse_hiding() returns trigger language plpgsql as
        $$ begin raise exception 'refused'; end $$;
      create trigger refuse_hiding before update on public.transactions
        for each row when (new.hidden) execute function public.refuse_hiding()`);
    onTestFinished(async () => {
      await db.exec("drop function public.refuse_hiding() cascade");
    });

    expect(await saveReimbursementAction(FRIEND, { links, edit: { hidden: true }, shown })).toEqual({
      ok: false,
      message:
        "The reimbursement was saved, but the row wasn't hidden, so it's showing now. Try again.",
    });
    expect(await stored(FRIEND)).toMatchObject({ type: "reimbursement", hidden: false });
    expect(await storedLinks()).toHaveLength(1);
  });

  describe("with nothing chosen", () => {
    it("keeps the links of a row another tab has made a reimbursement", async () => {
      await choose(FRIEND, only(DINNER));

      // This tab still shows it as Income.
      const save = { links: null, edit: { label: "Sam" }, shown: { ...shown, type: "income" } } as const;
      expect(await saveReimbursementAction(FRIEND, save)).toEqual({ ok: true });

      expect(await storedLinks()).toEqual([`${DINNER} 10000 10000`]);
      expect(await stored(FRIEND)).toMatchObject({ type: "reimbursement", note: "Sam" });
    });

    it("leaves a new reimbursement waiting", async () => {
      expect(await saveReimbursementAction(FRIEND, { links: null, shown })).toEqual({ ok: true });

      expect(await stored(FRIEND)).toMatchObject({ type: "reimbursement" });
      expect(await storedLinks()).toEqual([]);
    });

    it("isn't the same as payments the owner cleared, which removes the links", async () => {
      await choose(FRIEND, only(DINNER));

      expect(await saveReimbursementAction(FRIEND, { links: [] })).toEqual({ ok: true });
      expect(await storedLinks()).toEqual([]);
    });
  });

  it.each<[string, unknown]>([
    ["a type", { links: [], edit: { type: "income" } }],
    ["a bank field", { links: [], edit: { amount_minor: 1 } }],
    ["no links", {}],
    ["a part of zero", { links: [{ paymentId: DINNER, amountMinor: 0, countedMinor: 0 }] }],
    ["a part that isn't whole", { links: [{ paymentId: DINNER, amountMinor: 0.5, countedMinor: 0.5 }] }],
    ["a payment that isn't an ID", { links: [{ paymentId: "x", amountMinor: 1, countedMinor: 1 }] }],
    ["nothing", null],
  ])("isn't saved with %s, and no request is made", async (_name, save) => {
    const recorder = recordingClient(databaseClient(db));
    const rpc = vi.fn();
    app.client = Object.assign(recorder.client, { rpc });

    const result = await saveReimbursementAction(
      FRIEND,
      save as Parameters<typeof saveReimbursementAction>[1],
    );

    expect(result).toMatchObject({ ok: false });
    expect(rpc).not.toHaveBeenCalled();
    expect(recorder.requests).toEqual([]);
  });
});

describe("what Choose Payment reads", () => {
  it("takes one round trip", async () => {
    const recorder = recordingClient(databaseClient(db));
    app.client = recorder.client;

    await load();

    expect(recorder.rounds()).toBe(1);
  });

  it("is nothing for text that isn't an ID, with no request and no report", async () => {
    const recorder = recordingClient(databaseClient(db));
    app.client = recorder.client;

    expect(await loadPaymentsAction("SAMPLE")).toMatchObject({ ok: false });
    expect(recorder.requests).toEqual([]);
    expectReports(takeReports().reported, []);
  });

  it("offers no German payment with US Only, and keeps one that's linked, unnamed", async () => {
    await choose(FRIEND, only(HOTEL));
    app.countries = "us-only";

    expect((await load(SECOND)).payments.map((payment) => payment.id)).toEqual([DINNER]);
    const data = await load();
    expect(data.start.selected).toEqual([HOTEL]);
    expect(data.payments.find((payment) => payment.id === HOTEL)?.shown).toBeNull();

    const before = await storedLinks();
    await choose(FRIEND);
    expect(await storedLinks()).toEqual(before);
  });

  it.each([
    ["money out", DINNER],
    ["another user's row", NOT_MINE],
    ["a row that isn't there", id("99")],
  ])("is nothing for %s", async (_name, row) => {
    expect(await loadPaymentsAction(row)).toEqual({
      ok: false,
      message: "The payments can't be loaded. Close this, then try again.",
    });
  });
});
