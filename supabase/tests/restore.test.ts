import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { BACKUP_TABLES, type BackupData } from "@/features/data/backupFormat";
import { makeBackup } from "@/features/data/makeBackup";
import { readBackup } from "@/features/data/readBackup";
import { restoreBackup } from "@/features/data/restoreBackup";
import { apiReads } from "./apiReads";
import {
  createTestDatabase,
  insertTransaction,
  OWNER,
  withMfa,
  type TestUser,
} from "./harness";
import { secretKeyClient, type SecretKeyRequest } from "./secretKeyClient";

const MADE_AT = new Date("2026-12-24T08:15:30.000Z");
const STEPS = fileURLToPath(new URL("../../docs/restore.md", import.meta.url));

/** The login in the new project, which has another ID than the one backed up. */
const NEW_LOGIN: TestUser = { ...OWNER, id: "00000000-0000-4000-8000-00000000000c" };
const NEW_LOGIN_SQL = `insert into auth.users (id) values ('${NEW_LOGIN.id}')`;

const PAIR = "00000000-0000-4000-8000-0000000000aa";
const ROW_COUNT = 1205;

const PARTWAY =
  "The restore didn't finish, so this project may hold only part of the backup. Don't use it. The backup file is unchanged. Delete this project in the Supabase dashboard, then start again from step 1 with a new one.";

const yes = async () => true;

let source: PGlite;
let data: BackupData;
let empty: PGlite;

/** The grant the owner runs, from the written steps themselves, so the two can't differ. */
function grantInSteps(): string {
  const grants = [...readFileSync(STEPS, "utf8").matchAll(/```sql\n(grant [^`]+)```/g)];
  expect(new Set(grants.map((match) => match[1])).size).toBe(1);
  return grants[0][1];
}

async function backUp(db: PGlite, user: TestUser): Promise<BackupData> {
  const made = await makeBackup(apiReads(db, withMfa(user)), MADE_AT);
  if (!made.ok) throw new Error(made.message);
  const read = readBackup(made.file.bytes);
  if (!read.ok) throw new Error(read.message);
  return read.data;
}

/** Every table of a database as JSON, with one ID in place of the login's. */
async function allRows(db: PGlite, user: TestUser) {
  const tables: Record<string, string[]> = {};
  for (const { name } of BACKUP_TABLES) {
    const { rows } = await db.query<{ row: string }>(
      `select (to_jsonb(stored) || '{"user_id": "the login"}')::text as row
       from public.${name} as stored where user_id = $1 order by 1`,
      [user.id],
    );
    tables[name] = rows.map(({ row }) => row);
  }
  return tables;
}

async function countsIn(db: PGlite): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const { name } of BACKUP_TABLES) {
    const { rows } = await db.query<{ count: number }>(
      `select count(*)::int as count from public.${name}`,
    );
    counts[name] = rows[0].count;
  }
  return counts;
}

const NO_ROWS = Object.fromEntries(BACKUP_TABLES.map(({ name }) => [name, 0]));

/** A copy of a new project the owner has prepared: migrations, their login and the grant. */
async function newProject(): Promise<PGlite> {
  return (await empty.clone()) as PGlite;
}

beforeAll(async () => {
  source = await createTestDatabase();
  await source.exec(`
    ${insertTransaction(OWNER, "every-field", {
      purchased_on: "'2026-09-29'",
      amount_minor: "-9007199254740991",
      purpose: "'SYNTHETIC PURPOSE'",
      original_amount_minor: "-1100",
      original_currency: "'EUR'",
      original_rate: "'1.1364'",
      bank_type: "'DEBIT_CARD'",
      bank_category: "'Shopping'",
      ppd_id: "'PPD0001'",
      ordering_party_id: "'ORDER0001'",
      transfer_number: "'T0001'",
      balance_minor: "120005",
      type: "'spending'",
      category_id: `'${OWNER.categoryId}'`,
      category_source: "'manual'",
      suggested_category_id: `'${OWNER.categoryId}'`,
      note: "'=Ümlaut, \"quotes\" and a\nline break'",
      possible_duplicate: "true",
      created_at: "'2026-10-02T03:04:05.123456Z'",
    })};
    ${insertTransaction(OWNER, "hidden-row", { hidden: "true", note: "'Not ours'" })};
    ${insertTransaction(OWNER, "pair-out", { type: "'transfer'", transfer_pair_id: `'${PAIR}'` })};
    ${insertTransaction(OWNER, "pair-in", { type: "'transfer'", transfer_pair_id: `'${PAIR}'` })};
    insert into public.transactions (
      user_id, account_id, fingerprint, posted_on, amount_minor, currency, description,
      base_amount_minor, base_currency, base_rate
    )
    select '${OWNER.id}', '${OWNER.accountId}', 'many-' || row, date '2025-01-01' + row, row, 'USD',
      'SYNTHETIC SHOP', row, 'USD', '1'
    from generate_series(1, ${ROW_COUNT - 5}) as row;
    update public.settings set countries = 'us-and-germany' where user_id = '${OWNER.id}';
  `);
  data = await backUp(source, OWNER);

  empty = await createTestDatabase();
  await empty.exec(`
    truncate ${BACKUP_TABLES.map(({ name }) => `public.${name}`).join(", ")};
    delete from auth.users;
    ${NEW_LOGIN_SQL};
  `);
  await empty.exec(grantInSteps());
}, 60_000);

describe("a restore into a new project", () => {
  it("gives the new login every row exactly as it was: IDs, pairs, labels, hidden rows and bank columns", async () => {
    const project = await newProject();

    const result = await restoreBackup(secretKeyClient(project), data, yes);

    expect(result).toEqual({ ok: true, counts: data.counts });
    expect(data.counts.transactions).toBe(ROW_COUNT);
    expect(await allRows(project, NEW_LOGIN)).toEqual(await allRows(source, OWNER));
    expect(await countsIn(project)).toEqual(data.counts);
  });

  it("makes the same backup again, read by the new login through row-level security", async () => {
    const project = await newProject();
    await restoreBackup(secretKeyClient(project), data, yes);

    const again = await backUp(project, NEW_LOGIN);

    const sameLogin = JSON.stringify(again).replaceAll(NEW_LOGIN.id, OWNER.id);
    expect(JSON.parse(sameLogin)).toEqual(data);
  });
});

describe("a restore that's refused", () => {
  let project: PGlite;
  let requests: SecretKeyRequest[];

  beforeEach(async () => {
    project = await newProject();
    requests = [];
  });

  function restore(confirm = yes) {
    const client = secretKeyClient(project, async (request) => {
      requests.push(request);
    });
    return restoreBackup(client, data, confirm);
  }

  function writes() {
    return requests.filter(({ action }) => action === "insert");
  }

  const HOLDS_ROWS =
    "This project already holds rows, so nothing was restored. A restore only goes into a new, empty project. Check that the URL and secret key are the new project's.";

  it.each([
    ["accounts", `insert into public.accounts (user_id, name, last_four, format, currency, country)
      values ('${NEW_LOGIN.id}', 'Checking', '1111', 'chase-bank', 'USD', 'US')`],
    ["categories", `insert into public.categories (user_id, name) values ('${NEW_LOGIN.id}', 'Gas')`],
    ["fx_rates", `insert into public.fx_rates (user_id, rate_date, base, quote, rate)
      values ('${NEW_LOGIN.id}', '2026-10-01', 'EUR', 'USD', '1.08')`],
    ["settings", `insert into public.settings (user_id) values ('${NEW_LOGIN.id}')`],
  ])("refuses a project with one row in %s, and sends no write", async (_table, sql) => {
    await project.exec(sql);
    const before = await countsIn(project);
    let asked = false;

    const result = await restore(async () => (asked = true));

    expect(result).toEqual({ ok: false, message: HOLDS_ROWS });
    expect(asked).toBe(false);
    expect(writes()).toEqual([]);
    expect(await countsIn(project)).toEqual(before);
  });

  it("refuses rows that arrive while it waits for the answer", async () => {
    const result = await restore(async () => {
      await project.exec(`insert into public.settings (user_id) values ('${NEW_LOGIN.id}')`);
      return true;
    });

    expect(result).toEqual({ ok: false, message: HOLDS_ROWS });
    expect(writes()).toEqual([]);
  });

  it("writes nothing when the owner doesn't confirm", async () => {
    expect(await restore(async () => false)).toEqual({
      ok: false,
      message: "Nothing was restored, because you didn't confirm.",
    });
    expect(writes()).toEqual([]);
  });

  it("refuses a project with no login, or with two", async () => {
    await project.exec("insert into auth.users (id) values (gen_random_uuid())");
    expect(await restore()).toEqual({
      ok: false,
      message:
        "This project has more than one login, so nothing was restored. A new project has only yours.",
    });

    await project.exec("delete from auth.users");
    expect(await restore()).toEqual({
      ok: false,
      message:
        "This project has no login yet, so nothing was restored. Add yours in the Supabase dashboard, then run the restore again.",
    });
    expect(writes()).toEqual([]);
  });

  it.each([
    ["no tables", "drop schema public cascade; create schema public; grant usage on schema public to service_role"],
    ["a table missing", "drop table public.settings"],
    ["a column missing, so its migrations are behind", "alter table public.settings drop column countries"],
  ])("refuses a project with %s", async (_name, sql) => {
    await project.exec(sql);

    expect(await restore()).toEqual({
      ok: false,
      message:
        "This project doesn't have all the app's tables yet, so nothing was restored. Apply the migrations, then run the restore again.",
    });
    expect(writes()).toEqual([]);
  });

  it("refuses when the secret key can't use the tables yet", async () => {
    await project.exec("revoke all on all tables in schema public from service_role");

    expect(await restore()).toEqual({
      ok: false,
      message:
        "The secret key can't use this project's tables yet, so nothing was restored. Run the grant from the restore steps, then run the restore again.",
    });
  });
});

describe("a restore that fails partway", () => {
  it.each(BACKUP_TABLES.slice(1).map(({ name }) => name))(
    "says to delete the project when writing %s fails, and a second run refuses",
    async (failing) => {
      const project = await newProject();
      const client = secretKeyClient(project, async ({ table, action }) => {
        if (action === "insert" && table === failing) throw new Error("SYNTHETIC SHOP");
      });

      expect(await restoreBackup(client, data, yes)).toEqual({ ok: false, message: PARTWAY });

      const second = await restoreBackup(secretKeyClient(project), data, yes);
      expect(second).toMatchObject({
        ok: false,
        message: expect.stringMatching(/^This project already holds rows/),
      });
    },
  );

  it("says the same when a table's later rows fail, which can split a pair", async () => {
    const project = await newProject();
    let sent = 0;
    const client = secretKeyClient(project, async ({ table, action }) => {
      if (action === "insert" && table === "transactions" && ++sent === 2) throw new Error();
    });

    expect(await restoreBackup(client, data, yes)).toEqual({ ok: false, message: PARTWAY });

    const { transactions } = await countsIn(project);
    expect(transactions).toBeGreaterThan(0);
    expect(transactions).toBeLessThan(ROW_COUNT);
  });

  it("says the same when the connection throws instead of answering", async () => {
    const project = await newProject();
    const client = secretKeyClient(project);
    const throwing = {
      auth: client.auth,
      from: (table: string) => {
        if (table === "rules" && written) throw new Error("SYNTHETIC SHOP");
        const query = client.from(table);
        const insert = (rows: never) => {
          written = true;
          return query.insert(rows);
        };
        return { ...query, insert };
      },
    } as unknown as typeof client;
    let written = false;

    expect(await restoreBackup(throwing, data, yes)).toEqual({ ok: false, message: PARTWAY });
  });

  it("says nothing was written when the first write fails, and a second run then works", async () => {
    const project = await newProject();
    const client = secretKeyClient(project, async ({ action }) => {
      if (action === "insert") throw new Error();
    });

    expect(await restoreBackup(client, data, yes)).toEqual({
      ok: false,
      message:
        "The first write failed, so nothing was restored and the project is still empty. Check your connection, then run the restore again.",
    });
    expect(await countsIn(project)).toEqual(NO_ROWS);
    expect(await restoreBackup(secretKeyClient(project), data, yes)).toMatchObject({ ok: true });
  });

  it("reports a final count that differs from the file, by table", async () => {
    const project = await newProject();
    // The database drops one row and says nothing, which only a count shows.
    await project.exec(`
      create function public.drop_one() returns trigger language plpgsql as
        $$ begin if new.fingerprint = 'hidden-row' then return null; end if; return new; end $$;
      create trigger drop_one before insert on public.transactions
        for each row execute function public.drop_one();
    `);

    expect(await restoreBackup(secretKeyClient(project), data, yes)).toEqual({
      ok: false,
      message:
        "The project's rows don't match the backup: transactions 1204 of 1205. Don't use it. The backup file is unchanged. Delete this project in the Supabase dashboard, then start again from step 1 with a new one.",
    });
  });
});
