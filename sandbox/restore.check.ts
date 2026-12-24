import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { BACKUP_TABLES, type BackupData } from "@/features/data/backupFormat";
import { makeBackup } from "@/features/data/makeBackup";
import { readBackup } from "@/features/data/readBackup";
import { assertLocalSupabase } from "./guard.ts";
import { psql } from "./snapshot.ts";
import { totpCode } from "./totp.ts";
import { type Credentials, OWNER, readTotpSecret } from "./users.ts";

/**
 * Drives the owner's restore script against the local stack's own API, which
 * the database tests stand in for. It backs up the fake owner, empties the
 * local database into a "new project", and restores into it. The next flows
 * run puts the seeded rows back.
 */

/** The login in the "new project". Made up, and only ever in the local stack. */
const NEW_LOGIN: Credentials = {
  email: "restored-owner@sandbox.invalid",
  password: "sandbox-only-restored-password",
};

const TABLES = BACKUP_TABLES.map(({ name }) => `public.${name}`).join(", ");

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} isn't set. Use npm run sandbox:restore.`);
  return value;
}

function clientWith(keyName: string): SupabaseClient {
  return createClient(required("SANDBOX_URL"), required(keyName), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function check({ error }: { error: unknown }): void {
  if (error) throw error instanceof Error ? error : new Error(JSON.stringify(error));
}

/** Signs in with a password, then a code: from `secret`, or from a new authenticator. */
async function signIn({ email, password }: Credentials, secret?: string): Promise<SupabaseClient> {
  const client = clientWith("SANDBOX_PUBLISHABLE_KEY");
  check(await client.auth.signInWithPassword({ email, password }));

  let factor: { id: string; secret: string };
  if (secret === undefined) {
    const enrolled = await client.auth.mfa.enroll({ factorType: "totp", issuer: "Budget Builder" });
    if (enrolled.error) throw enrolled.error;
    factor = { id: enrolled.data.id, secret: enrolled.data.totp.secret };
  } else {
    const factors = await client.auth.mfa.listFactors();
    if (factors.error) throw factors.error;
    factor = { id: factors.data.totp[0].id, secret };
  }
  check(
    await client.auth.mfa.challengeAndVerify({
      factorId: factor.id,
      code: totpCode(factor.secret, Date.now() / 1000),
    }),
  );
  return client;
}

async function backUp(client: SupabaseClient): Promise<{ bytes: Uint8Array; data: BackupData }> {
  const made = await makeBackup(client, new Date());
  if (!made.ok) throw new Error(made.message);
  const read = readBackup(made.file.bytes);
  if (!read.ok) throw new Error(read.message);
  return { bytes: made.file.bytes, data: read.data };
}

/** Runs the script as the owner does, with what they'd type at its question. */
function restore(path: string, typed: string) {
  const { status, stdout, stderr } = spawnSync("npm", ["run", "restore", "--", path], {
    encoding: "utf8",
    input: typed,
    env: {
      ...process.env,
      RESTORE_PROJECT_URL: required("SANDBOX_URL"),
      RESTORE_SECRET_KEY: required("SANDBOX_SECRET_KEY"),
    },
  });
  const said = stdout + stderr;
  // Whatever happens, it never says the key, the address or a merchant.
  expect(said).not.toContain(required("SANDBOX_SECRET_KEY"));
  expect(said).not.toContain(required("SANDBOX_URL"));
  expect(said).not.toMatch(/SAMPLE|Muster|Beispiel/);
  return { status, said };
}

function rowsIn(table: string): number {
  return Number(psql(`select count(*) from public.${table}`));
}

/** The grant or revoke the owner runs, from the written steps themselves. */
function sqlInSteps(verb: "grant" | "revoke"): string {
  const sql = [...readFileSync("docs/restore.md", "utf8").matchAll(/```sql\n([^`]+)```/g)]
    // A block inside a numbered step is indented.
    .map((match) => match[1].trim())
    .find((block) => block.startsWith(`${verb} `));
  if (sql === undefined) throw new Error(`docs/restore.md has no ${verb}.`);
  return sql;
}

/** The same rows under one ID, so two logins' backups can be compared. */
function withoutLogin({ counts, rows }: BackupData) {
  const [{ user_id: login }] = rows.settings;
  return JSON.parse(JSON.stringify({ counts, rows }).replaceAll(String(login), "the login"));
}

test("a backup restores into a new project through the real API", async ({}, testInfo) => {
  // It runs the script eight times, each a new process.
  test.setTimeout(180_000);
  assertLocalSupabase(required("SANDBOX_URL"));
  const original = await backUp(await signIn(OWNER, readTotpSecret(OWNER)));
  const file = testInfo.outputPath("backup.zip");
  writeFileSync(file, original.bytes);

  // The rows of every fake owner are still here, as they would be in the live project.
  const live = restore(file, "restore\n");
  expect(live.said).toContain("This project already holds rows, so nothing was restored.");
  expect(live.status).toBe(1);

  try {
    psql(`truncate ${TABLES}; delete from auth.users;`);
    psql(`revoke all on ${TABLES} from service_role`);
    expect(restore(file, "restore\n").said).toContain("The secret key can't use this project's tables yet");
    psql(sqlInSteps("grant"));
    expect(restore(file, "restore\n").said).toContain("This project has no login yet");
    check(await clientWith("SANDBOX_SECRET_KEY").auth.admin.createUser({ ...NEW_LOGIN, email_confirm: true }));

    // No answer, and Return alone, both stop it.
    for (const typed of ["", "\n"]) {
      expect(restore(file, typed).said).toContain("Nothing was restored, because you didn't confirm.");
    }
    expect(BACKUP_TABLES.map(({ name }) => rowsIn(name))).toEqual(BACKUP_TABLES.map(() => 0));

    // Postgres refuses a rule with both a type and a category, after three tables are in.
    // Every rule gets a type, because which ones have a category changes with each seed's IDs.
    const rules = original.data.rows.rules.map((rule) => ({ ...rule, type: "personal" }));
    expect(rules.some((rule) => "category_id" in rule && rule.category_id !== null)).toBe(true);
    const broken = { ...original.data.rows, rules };
    const brokenFile = testInfo.outputPath("data.json");
    writeFileSync(brokenFile, JSON.stringify({ ...original.data, rows: broken }));
    const partway = restore(brokenFile, "restore\n");
    expect(partway.said).toContain("This file has no checksum");
    expect(partway.said).toContain(
      "The restore stopped at rules (code 23514), so this project may hold only part",
    );
    expect(partway.status).toBe(1);
    expect(rowsIn("transactions")).toBe(original.data.counts.transactions);
    expect(rowsIn("rules")).toBe(0);
    expect(restore(file, "restore\n").said).toContain("This project already holds rows");

    psql(`truncate ${TABLES}`);
    const whole = restore(file, "restore\n");
    expect(whole.said).toContain("Restore finished.");
    expect(whole.status).toBe(0);
    expect(whole.said).not.toContain("checksum");
    console.log(whole.said);

    // Read back as the new login, with MFA, through row-level security, once
    // the secret key's rights are gone, as at the end of a real restore.
    psql(sqlInSteps("revoke"));
    const again = await backUp(await signIn(NEW_LOGIN));
    expect(withoutLogin(again.data)).toEqual(withoutLogin(original.data));
  } finally {
    // As the local stack had it, since the seed's snapshot doesn't hold grants.
    psql(`grant all on ${TABLES} to service_role`);
  }
});
