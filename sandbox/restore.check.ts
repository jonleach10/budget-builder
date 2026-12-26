import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { BACKUP_TABLES, type BackupData } from "@/features/data/backupFormat";
import { makeBackup } from "@/features/data/makeBackup";
import { readBackup } from "@/features/data/readBackup";
import { ignoreReports } from "@/features/monitoring/__fixtures__/fakeReporter";
import { assertLocalSupabase } from "./guard.ts";
import { openLogIn } from "./signIn.ts";
import { psql } from "./snapshot.ts";
import { totpCode } from "./totp.ts";
import { type Credentials, OWNER, readTotpSecret } from "./users.ts";

/**
 * Drives the owner's restore script against the local stack's own API, which
 * the database tests stand in for. It backs up the fake owner, empties the
 * local database into a "new project", and restores into it. Then it follows
 * the written steps as the owner does, in a terminal and in the app, so it
 * needs the sandbox's app running. The next flows run puts the seeded rows back.
 */

/** The login in the "new project". Made up, and only ever in the local stack. */
const NEW_LOGIN: Credentials = {
  email: "restored-owner@sandbox.invalid",
  password: "sandbox-only-restored-password",
};

/** What the Control and C keys send. */
const CONTROL_C = String.fromCharCode(3);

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

/** Signs in with a password, then a code from the authenticator holding `secret`. */
async function signIn({ email, password }: Credentials, secret: string): Promise<SupabaseClient> {
  const client = clientWith("SANDBOX_PUBLISHABLE_KEY");
  check(await client.auth.signInWithPassword({ email, password }));

  const factors = await client.auth.mfa.listFactors();
  if (factors.error) throw factors.error;
  check(
    await client.auth.mfa.challengeAndVerify({
      factorId: factors.data.totp[0].id,
      code: totpCode(secret, Date.now() / 1000),
    }),
  );
  return client;
}

/** Logs in to the app with a password, sets up an authenticator, and gives its key. */
async function setUpInApp(page: Page, { email, password }: Credentials): Promise<string> {
  await openLogIn(page);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log In" }).click();

  await page.waitForURL("**/login/mfa/setup", { waitUntil: "networkidle" });
  const secret = (await page.locator("code").textContent())?.trim() ?? "";
  await page.getByLabel("Code").fill(totpCode(secret, Date.now() / 1000));
  await page.getByRole("button", { name: "Verify Code" }).click();
  await page.waitForURL(({ pathname }) => !pathname.startsWith("/login"));
  return secret;
}

/** The commands in one numbered step of docs/restore.md, as the owner copies them. */
function commandsInStep(step: number): string[] {
  const steps = readFileSync("docs/restore.md", "utf8");
  const text = steps.slice(steps.indexOf(`### ${step}. `), steps.indexOf(`### ${step + 1}. `));
  return [...text.matchAll(/```sh\n([^`]+?)\n```/g)].map((match) => match[1]);
}

/** What the owner sees, and what they then type or paste. */
type Turn = { sees: string; types: string };

/**
 * A terminal window of the owner's: zsh on a real terminal device, which macOS's
 * `script` gives it. Each turn waits for its words to appear, then types. Gives
 * everything the window showed. Typing goes through `cat`, because `script`
 * refuses the socket Node gives a child, and takes a shell's pipe.
 */
async function inTerminal(turns: readonly Turn[]): Promise<string> {
  const window = spawn("cat | script -q /dev/null zsh -f", {
    shell: true,
    env: { ...process.env, TERM: "dumb" },
  });
  let shown = "";
  let read = 0;
  for (const output of [window.stdout, window.stderr]) {
    output.on("data", (text: Buffer) => (shown += text.toString()));
  }
  const closed = new Promise<void>((resolve) => window.on("close", () => resolve()));
  /** Waits for the words to appear after those of the turn before. */
  async function appears(words: string): Promise<void> {
    const until = Date.now() + 30_000;
    while (Date.now() < until) {
      const at = shown.indexOf(words, read);
      if (at !== -1) {
        read = at + words.length;
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    const safe = shown.replaceAll(required("SANDBOX_SECRET_KEY"), "(the key)");
    throw new Error(`The terminal never showed ${JSON.stringify(words)}. It showed:\n${safe}`);
  }

  try {
    for (const { sees, types } of turns) {
      await appears(sees);
      window.stdin.write(types);
    }
    window.stdin.end("exit\n");
    await closed;
  } finally {
    // Ends `cat`, and the window with it, if a turn failed.
    window.stdin.end();
  }
  return shown;
}

/** Splits one payment, so there are parts to bring back. The seed has none. */
async function splitOnePayment(client: SupabaseClient): Promise<void> {
  const { data, error } = await client
    .from("transactions")
    .select("id, amount_minor")
    .match({ type: "spending", hidden: false })
    .is("transfer_pair_id", null)
    .lt("amount_minor", -100)
    .limit(1)
    .single();
  if (error) throw error;
  check(
    await client.rpc("set_split", {
      p_transaction_id: data.id,
      p_parts: [
        { amount_minor: -100, type: "personal", note: "SAMPLE PART" },
        { amount_minor: data.amount_minor + 100, type: "personal" },
      ],
    }),
  );
}

async function backUp(client: SupabaseClient): Promise<{ bytes: Uint8Array; data: BackupData }> {
  const made = await makeBackup(client, new Date(), ignoreReports);
  if (!made.ok) throw new Error(made.message);
  const read = readBackup(made.file.bytes);
  if (!read.ok) throw new Error(read.message);
  return { bytes: made.file.bytes, data: read.data };
}

/** Runs the script as the owner does, with what they'd type at its question. */
function restore(path: string, typed: string, secretKey = required("SANDBOX_SECRET_KEY")) {
  const { status, stdout, stderr } = spawnSync("npm", ["run", "restore", "--", path], {
    encoding: "utf8",
    input: typed,
    env: {
      ...process.env,
      RESTORE_PROJECT_URL: required("SANDBOX_URL"),
      RESTORE_SECRET_KEY: secretKey,
    },
  });
  const said = stdout + stderr;
  // Whatever happens, it never says the key, the address or a merchant.
  expect(said).not.toContain(secretKey);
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

/** Runs SQL as the dashboard's SQL Editor does, as a role that isn't a superuser. */
function asDashboard(sql: string): void {
  psql(`set role postgres; ${sql}`);
}

/**
 * Steps 7 to 9 in one terminal window, with the steps' own commands. At the
 * question the owner first presses Return, then Control-C, and then answers it.
 * The backup sits in a folder whose name has spaces, as the steps' folder does.
 */
async function followSteps(file: string): Promise<string> {
  const folder = join(dirname(file), "Budget Builder Backups");
  mkdirSync(folder, { recursive: true });
  copyFileSync(file, join(folder, "backup.zip"));
  // How a file dragged from Finder arrives.
  const dragged = join(folder, "backup.zip").replaceAll(" ", "\\ ");

  const [readUrl, readKey, exportBoth] = commandsInStep(7);
  const [run] = commandsInStep(8);
  const [clear] = commandsInStep(9);
  const question = "Type restore to write the backup into this project: ";
  const answer = (types: string): Turn[] => [
    { sees: "ready> ", types: `${run}${dragged}\n` },
    { sees: question, types },
  ];
  return inTerminal([
    // A prompt to wait for. In two halves, so the echo of this line isn't taken for it.
    { sees: "% ", types: "PS1='rea''dy> '\n" },
    { sees: "ready> ", types: `${readUrl}\n` },
    { sees: "\nProject URL: ", types: `${required("SANDBOX_URL")}\n` },
    { sees: "ready> ", types: `${readKey}\n` },
    { sees: "\nSecret key: ", types: `${required("SANDBOX_SECRET_KEY")}\n` },
    { sees: "ready> ", types: `${exportBoth}\n` },
    ...answer("\n"),
    ...answer(CONTROL_C),
    ...answer("restore\n"),
    { sees: "Restore finished.", types: "" },
    { sees: "ready> ", types: `${clear}\n` },
    { sees: "ready> ", types: 'echo "[$RESTORE_PROJECT_URL$RESTORE_SECRET_KEY]"\n' },
    { sees: "\n[]", types: "" },
  ]);
}

test("a backup restores into a new project through the real API", async ({ page }, testInfo) => {
  // It runs the script eleven times, each a new process.
  test.setTimeout(240_000);
  assertLocalSupabase(required("SANDBOX_URL"));
  const owner = await signIn(OWNER, readTotpSecret(OWNER));
  await splitOnePayment(owner);
  const original = await backUp(owner);
  expect(original.data.counts.transaction_parts).toBe(2);
  const file = testInfo.outputPath("backup.zip");
  writeFileSync(file, original.bytes);

  // The rows of every fake owner are still here, as they would be in the live project.
  const live = restore(file, "restore\n");
  expect(live.said).toContain("This project already holds rows, so nothing was restored.");
  expect(live.status).toBe(1);

  // A secret key the project doesn't know, such as one from another project.
  const wrongKey = restore(file, "restore\n", "sb_secret_of_another_project");
  expect(wrongKey.said).toContain("The project didn't answer this URL and secret key");
  expect(wrongKey.status).toBe(1);

  try {
    psql(`truncate ${TABLES}; delete from auth.users;`);
    psql(`revoke all on ${TABLES} from service_role`);
    expect(restore(file, "restore\n").said).toContain("The secret key can't use this project's tables yet");
    asDashboard(sqlInSteps("grant"));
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
    const shown = await followSteps(file);
    // The key is pasted, and never shown. The URL is, as the owner pastes it.
    expect(shown).not.toContain(required("SANDBOX_SECRET_KEY"));
    expect(shown).not.toMatch(/SAMPLE|Muster|Beispiel/);
    expect(shown).not.toContain("checksum");
    console.log(shown);
    expect(shown.split("Nothing was restored, because you didn't confirm.")).toHaveLength(3);
    expect(BACKUP_TABLES.map(({ name }) => rowsIn(name))).toEqual(
      BACKUP_TABLES.map(({ name }) => original.data.counts[name]),
    );

    // The end of a real restore: the secret key's rights go, then the owner
    // logs in and sets up an authenticator. The countries came with the
    // backup, so the app opens on the Overview, not the setup step.
    asDashboard(sqlInSteps("revoke"));
    const secret = await setUpInApp(page, NEW_LOGIN);
    expect(new URL(page.url()).pathname).toBe("/");
    const labeled = original.data.rows.transactions.find(({ note }) => note === "Weekly shop");
    await page.goto(`/transactions?month=${String(labeled?.posted_on).slice(0, 7)}`);
    await expect(page.getByText("Weekly shop").first()).toBeVisible();

    // Every value, read back as the new login through row-level security.
    const again = await backUp(await signIn(NEW_LOGIN, secret));
    expect(withoutLogin(again.data)).toEqual(withoutLogin(original.data));
  } finally {
    // As the local stack had it, since the seed's snapshot doesn't hold grants.
    psql(`grant all on ${TABLES} to service_role`);
  }
});
