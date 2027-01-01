import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { expectReports } from "@/features/monitoring/__fixtures__/expectReports";
import { fakeReporter } from "@/features/monitoring/__fixtures__/fakeReporter";
import { correctBalance, deleteBalance, enterBalance } from "@/features/savings/savingsChanges";
import { savingsWrites } from "@/features/savings/savingsWrites";
import { databaseClient } from "./databaseClient";
import { createTestDatabase, OTHER, OWNER, passwordOnly, withMfa, type Session, type TestUser } from "./harness";

/** Entering, correcting and deleting a balance, on the real table with its keys and policies. */

const id = (last: string) => `00000000-0000-4000-8000-0000000000${last}`;
const [DOLLARS, EUROS, THEIRS] = [id("d1"), id("d2"), id("d3")];
const TODAY = "2026-11-08";
const OCT_1 = { on: "2026-10-01", amountMinor: 985_000 };
const OCT_31 = { on: "2026-10-31", amountMinor: 990_000 };

const insertAccount = (user: TestUser, account: string, place: string) =>
  `insert into public.accounts (id, user_id, name, last_four, format, currency, country, is_savings)
    values ('${account}', '${user.id}', 'Synthetic Savings', '4444', ${place}, true)`;

let db: PGlite;
let report: ReturnType<typeof fakeReporter>;

beforeAll(async () => {
  db = await createTestDatabase();
  await db.exec(
    [
      insertAccount(OWNER, DOLLARS, "'chase-bank', 'USD', 'US'"),
      insertAccount(OWNER, EUROS, "'commerzbank', 'EUR', 'DE'"),
      insertAccount(OTHER, THEIRS, "'chase-bank', 'USD', 'US'"),
    ].join(";\n"),
  );
}, 60_000);

afterAll(() => db.close());

beforeEach(async () => {
  await db.exec("delete from public.savings_balances");
  report = fakeReporter();
});

const storeOf = (session: Session = withMfa(OWNER)) =>
  savingsWrites(databaseClient(db, session), report.report);

const enter = (accountId: string, balance = OCT_1, session?: Session) =>
  enterBalance(storeOf(session), { accountId, balance, replaces: null }, TODAY);

/** Everything the table holds, whoever's it is. */
async function held() {
  const { rows } = await db.query<Record<string, unknown>>(`
    select user_id, account_id, balance_on::text as day, amount_minor::int as minor, currency
    from public.savings_balances order by account_id, balance_on`);
  return rows.map(({ user_id, account_id, day, minor, currency }) => [user_id, account_id, day, minor, currency]);
}

async function shown(accountId: string, on: string) {
  const entry = await storeOf().entryOn(accountId, on);
  if (entry === null || entry === "failed") throw new Error("Expected an entry.");
  return entry;
}

describe("a balance the owner enters", () => {
  it("is stored as theirs, in the account's own currency", async () => {
    expect(await enter(EUROS)).toEqual({ ok: true });
    expect(await enter(DOLLARS, { on: "2026-10-01", amountMinor: -5 })).toEqual({ ok: true });

    expect(await held()).toEqual([
      [OWNER.id, DOLLARS, "2026-10-01", -5, "USD"],
      [OWNER.id, EUROS, "2026-10-01", 985_000, "EUR"],
    ]);
    expectReports(report.reported, []);
  });

  it("replaces the day's balance once it was shown, and stays one a day", async () => {
    await enter(EUROS);
    const balance = { ...OCT_1, amountMinor: 988_000 };

    expect(await enter(EUROS, balance)).toMatchObject({ ok: false });
    expect(await held()).toEqual([[OWNER.id, EUROS, "2026-10-01", 985_000, "EUR"]]);

    const replaces = await shown(EUROS, OCT_1.on);
    expect(await enterBalance(storeOf(), { accountId: EUROS, balance, replaces }, TODAY)).toEqual({ ok: true });
    expect(await held()).toEqual([[OWNER.id, EUROS, "2026-10-01", 988_000, "EUR"]]);
  });

  it("tells a day that was taken in between from a failure", async () => {
    await enter(EUROS);

    expect(await storeOf().add(EUROS, OCT_31)).toBe("done");
    expect(await storeOf().add(EUROS, OCT_1)).toBe("taken");
    expectReports(report.reported, []);
  });

  it("goes to no account but the owner's own savings accounts", async () => {
    // Another user's, a checking account, and none at all.
    for (const accountId of [THEIRS, OWNER.accountId, id("d9")]) {
      expect(await enter(accountId)).toMatchObject({
        ok: false,
        message: expect.stringContaining("no longer a savings account"),
      });
    }
    expect(await held()).toEqual([]);
  });
});

describe("a correction", () => {
  it("changes the entry's day and amount in place", async () => {
    await enter(EUROS);
    const entry = await shown(EUROS, OCT_1.on);

    expect(await correctBalance(storeOf(), entry, { balance: OCT_31, newestDay: TODAY })).toEqual({ ok: true });
    expect(await held()).toEqual([[OWNER.id, EUROS, "2026-10-31", 990_000, "EUR"]]);
    expect(await shown(EUROS, OCT_31.on)).toMatchObject({ id: entry.id });
  });

  it("can't move onto a day that has one, and changes neither", async () => {
    await enter(EUROS);
    await enter(EUROS, OCT_31);
    const entry = await shown(EUROS, OCT_1.on);
    const before = await held();

    expect(
      await correctBalance(storeOf(), entry, { balance: { ...OCT_31, amountMinor: 1 }, newestDay: TODAY }),
    ).toMatchObject({ ok: false, message: expect.stringContaining("already has a balance") });
    expect(await held()).toEqual(before);
    expectReports(report.reported, []);
  });
});

describe("a delete", () => {
  it("takes the one entry, and leaves the account and its other entries", async () => {
    await enter(EUROS);
    await enter(EUROS, OCT_31);
    await enter(DOLLARS);

    expect(await deleteBalance(storeOf(), await shown(EUROS, OCT_1.on))).toEqual({ ok: true });
    expect(await held()).toEqual([
      [OWNER.id, DOLLARS, "2026-10-01", 985_000, "USD"],
      [OWNER.id, EUROS, "2026-10-31", 990_000, "EUR"],
    ]);
    const { rows } = await db.query("select id from public.accounts where is_savings");
    expect(rows).toHaveLength(3);
  });
});

describe("anyone but the owner with MFA", () => {
  it.each<[string, Session]>([
    ["another user", withMfa(OTHER)],
    ["the owner with a password alone", passwordOnly(OWNER)],
  ])("changes nothing: %s", async (_who, session) => {
    await enter(EUROS);
    const entry = await shown(EUROS, OCT_1.on);
    const before = await held();
    const store = storeOf(session);

    expect(await store.entry(entry.id)).toBeNull();
    expect(await store.change(entry.id, OCT_31)).toBe("missing");
    expect(await store.remove(entry.id)).toBe("missing");
    expect(await store.add(EUROS, OCT_31)).toBe("missing");
    expect(await held()).toEqual(before);
  });
});
