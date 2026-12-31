import type { PGlite, Transaction } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, insertSavingsBalance, OTHER, OWNER, runAs, withMfa } from "./harness";

const ACCOUNT = OWNER.accountId;

let db: PGlite;

beforeAll(async () => {
  db = await createTestDatabase();
  await db.exec(insertSavingsBalance(OWNER));
}, 60_000);

afterAll(() => db.close());

const asOwner = <T>(work: (tx: Transaction) => Promise<T>) => runAs(db, withMfa(OWNER), work);

const enter = (day: string, minor: number, { account = ACCOUNT, currency = "USD" } = {}) =>
  `insert into public.savings_balances (account_id, balance_on, amount_minor, currency)
   values ('${account}', '${day}', ${minor}, '${currency}')`;

async function stored(tx: Transaction) {
  const { rows } = await tx.query(
    `select balance_on::text as day, amount_minor::float8 as minor, currency
     from public.savings_balances order by balance_on`,
  );
  return rows;
}

describe("an entered balance", () => {
  it("can be below zero, or zero", async () => {
    await asOwner(async (tx) => {
      await tx.exec(enter("2026-10-02", -5000));
      await tx.exec(enter("2026-10-03", 0));
      expect(await stored(tx)).toMatchObject([{ minor: 123456 }, { minor: -5000 }, { minor: 0 }]);
    });
  });

  it("is replaced by a second one for its day, the way the app will save it", async () => {
    await asOwner(async (tx) => {
      await tx.exec(`${enter("2026-10-01", 200000)}
        on conflict (user_id, account_id, balance_on) do update
          set amount_minor = excluded.amount_minor, currency = excluded.currency`);
      expect(await stored(tx)).toEqual([{ day: "2026-10-01", minor: 200000, currency: "USD" }]);
    });
  });

  it("can be corrected in place, its day included", async () => {
    await asOwner(async (tx) => {
      await tx.exec("update public.savings_balances set balance_on = '2026-09-30', amount_minor = 1");
      expect(await stored(tx)).toEqual([{ day: "2026-09-30", minor: 1, currency: "USD" }]);
    });
  });

  it.each([
    ["a second one for its day", enter("2026-10-01", 1), /one_balance_a_day/],
    ["a currency the account isn't in", enter("2026-10-02", 1, { currency: "EUR" }), /savings_balances_account_fkey/],
    ["another user's account", enter("2026-10-02", 1, { account: OTHER.accountId }), /savings_balances_account_fkey/],
    ["a day that isn't one", enter("2026-02-30", 1), /date/],
    ["part of a cent", enter("2026-10-02", 0).replace(" 0,", " '1.5',"), /invalid input syntax/],
  ])("refuses %s", async (_name, sql, reason) => {
    await expect(asOwner((tx) => tx.exec(sql))).rejects.toThrow(reason);
  });

  it("keeps its account from being deleted", async () => {
    await expect(
      asOwner((tx) => tx.exec("delete from public.transactions; delete from public.accounts")),
    ).rejects.toThrow(/savings_balances_account_fkey/);
  });
});
