import { execFile } from "node:child_process";
import { SECOND_USER } from "../users.ts";
import { expect, test } from "./test.ts";

/**
 * RMB-01 and SPL-02: two saves at the same moment, on the sandbox's own Postgres. The
 * database tests run in one session, so they can't see one save wait for
 * another. Each save here is a session of its own, with the rights the app has.
 */

const DB_CONTAINER = "supabase_db_budget-builder-sandbox";
const HOLDS_FOR_SECONDS = 2;

const id = (last: string) => `00000000-0000-4000-8000-00000000f${last}`;
const ACCOUNT = id("001");
const [DINNER, HOTEL] = [id("011"), id("012")];
const [FRIEND, SECOND_FRIEND] = [id("021"), id("022")];
const USER = `(select id from auth.users where email = '${SECOND_USER.email}')`;

type Reply = { ok: boolean; said: string; seconds: number };

/** Runs SQL in a session of its own. */
function run(sql: string): Promise<Reply> {
  const started = Date.now();
  return new Promise((resolve) => {
    execFile(
      "docker",
      ["exec", DB_CONTAINER, "psql", "-U", "supabase_admin", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-qAt", "-c", sql],
      (error, stdout, stderr) =>
        resolve({ ok: error === null, said: stdout + stderr, seconds: (Date.now() - started) / 1000 }),
    );
  });
}

type Part = { payment: string; cents: number };

/** SQL as the app's own request runs it: the user's session, in one transaction. */
function asUser(sql: string): string {
  return `
    begin;
    select set_config('request.jwt.claims',
      json_build_object('sub', ${USER}, 'role', 'authenticated', 'aal', 'aal2')::text, true);
    set local role authenticated;
    ${sql}
    commit;`;
}

/** One save as the app sends it, which can hold its locks a while before it ends. */
function save(moneyIn: string, parts: readonly Part[], holds = 0): Promise<Reply> {
  const links = JSON.stringify(
    parts.map(({ payment, cents }) => ({ payment_id: payment, amount_minor: cents, counted_minor: cents })),
  );
  return run(asUser(`select public.set_reimbursement('${moneyIn}', '${links}'); select pg_sleep(${holds});`));
}

async function mustRun(sql: string): Promise<string> {
  const { ok, said } = await run(sql);
  expect(ok, said).toBe(true);
  return said.trim();
}

const takeRowsOut = () =>
  mustRun(`
    delete from public.transactions where account_id = '${ACCOUNT}';
    delete from public.accounts where id = '${ACCOUNT}';`);

test.beforeEach(async () => {
  await takeRowsOut();
  const row = (rowId: string, cents: number, type: string) => `(
    '${rowId}', ${USER}, '${ACCOUNT}', 'lock-${rowId}', '2026-10-01', ${cents}, 'USD', 'SAMPLE LOCK',
    ${cents}, 'USD', '1', ${type})`;
  await mustRun(`
    insert into public.accounts (id, user_id, name, last_four, format, currency, country)
      values ('${ACCOUNT}', ${USER}, 'Lock test', '0001', 'chase-bank', 'USD', 'US');
    insert into public.transactions (id, user_id, account_id, fingerprint, posted_on, amount_minor, currency,
      description, base_amount_minor, base_currency, base_rate, type)
    values ${[
      row(DINNER, -10000, "'spending'"),
      row(HOTEL, -10000, "'spending'"),
      row(FRIEND, 10000, "null"),
      row(SECOND_FRIEND, 10000, "null"),
    ].join(", ")};`);
});

// The second user has no rows, and other flows count on it.
test.afterAll(takeRowsOut);

test("RMB-01 a second save for the same payment waits for the first, and can't fill it again", async () => {
  const first = save(FRIEND, [{ payment: DINNER, cents: 10000 }], HOLDS_FOR_SECONDS);
  // Long enough for the first to have its locks, and well before it lets go.
  await new Promise((resolve) => setTimeout(resolve, (HOLDS_FOR_SECONDS * 1000) / 3));
  const second = await save(SECOND_FRIEND, [{ payment: DINNER, cents: 10000 }]);

  expect((await first).said).not.toContain("ERROR");
  expect(second.ok).toBe(false);
  expect(second.said).toContain("The parts add up to more than a payment.");
  expect(second.seconds, "it waited for the first").toBeGreaterThan(HOLDS_FOR_SECONDS / 3);
  expect(
    await mustRun(`select count(*) || ' ' || sum(counted_minor) from public.reimbursement_links where payment_id = '${DINNER}'`),
  ).toBe("1 10000");
});

test("RMB-01 two saves that name the same payments in opposite orders both go in", async () => {
  test.setTimeout(120_000);
  const forward = [{ payment: DINNER, cents: 100 }, { payment: HOTEL, cents: 100 }];
  for (let round = 1; round <= 10; round += 1) {
    const replies = await Promise.all([save(FRIEND, forward), save(SECOND_FRIEND, forward.toReversed())]);
    for (const { ok, said } of replies) expect(ok, `round ${round}: ${said}`).toBe(true);
  }
});

test("SPL-02 a split waits for a reimbursement of the same payment, and is then refused", async () => {
  const linking = save(FRIEND, [{ payment: DINNER, cents: 10000 }], HOLDS_FOR_SECONDS);
  await new Promise((resolve) => setTimeout(resolve, (HOLDS_FOR_SECONDS * 1000) / 3));
  const half = { amount_minor: -5000, type: "personal" };
  const splitting = await run(asUser(`select public.set_split('${DINNER}', '${JSON.stringify([half, half])}');`));

  expect((await linking).said).not.toContain("ERROR");
  expect(splitting.ok).toBe(false);
  expect(splitting.said).toContain("That row has a reimbursement linked.");
  expect(await mustRun(`select type from public.transactions where id = '${DINNER}'`)).toBe("spending");
});
