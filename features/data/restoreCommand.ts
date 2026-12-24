import type { SupabaseClient } from "@supabase/supabase-js";
import { BACKUP_TABLES, type BackupData } from "./backupFormat.ts";
import { readBackup } from "./readBackup.ts";
import { restoreBackup } from "./restoreBackup.ts";

export type RestoreCommandDeps = {
  /** What was typed after the command: one backup file. */
  paths: readonly string[];
  env: Readonly<Record<string, string | undefined>>;
  readFile: (path: string) => Promise<Uint8Array>;
  connect: (url: string, secretKey: string) => SupabaseClient;
  /** Gives what the owner typed, or "" when there's nobody to ask. */
  ask: (question: string) => Promise<string>;
  say: (line: string) => void;
};

const NO_FILE = "Name one backup file after the command. The steps are in docs/restore.md.";

const NO_SETTINGS =
  "RESTORE_PROJECT_URL and RESTORE_SECRET_KEY aren't both set. Follow step 7 in docs/restore.md.";

const WRONG_URL =
  "RESTORE_PROJECT_URL isn't a Supabase project's URL, which starts with https:// and ends in .supabase.co. Set it again with step 7 in docs/restore.md.";

const WRONG_KEY =
  "RESTORE_SECRET_KEY isn't a secret key, which starts with sb_secret_. Set it again with step 7 in docs/restore.md.";

const NOT_READ = "The backup file can't be opened, so nothing was restored. Check its path.";

const NO_CHECKSUM =
  "This file has no checksum, so a changed value can't be found. Use the zip if you have it.";

const NOT_STARTED = "The restore couldn't start, so nothing was restored. Run it again.";

/** The word that starts the restore. Return alone, or anything else, stops it. */
const GO = "restore";

const HOSTED_URL = /^https:\/\/([a-z]{20})\.supabase\.co$/;
const SANDBOX_URL = "http://127.0.0.1:54321";

/**
 * The project's address, and words that tell it from another without giving the
 * address away: the last four of its ID's twenty letters. Null for any other site.
 */
function projectFrom(setting: string): { url: string; label: string } | null {
  if (!URL.canParse(setting)) return null;
  // The dashboard gives the URL with a path in some places.
  const url = new URL(setting).origin;
  if (url === SANDBOX_URL) return { url, label: "It's the local sandbox on this Mac." };
  const id = HOSTED_URL.exec(url)?.[1];
  if (id === undefined) return null;
  return {
    url,
    label: `Its ID ends in: ${id.slice(-4)}\nCompare those four letters with the new project's address in Safari. If they differ, press Return to stop.`,
  };
}

function countLines(counts: BackupData["counts"]): string[] {
  const width = Math.max(...BACKUP_TABLES.map(({ name }) => name.length)) + 2;
  return BACKUP_TABLES.map(({ name }) => `  ${name.padEnd(width)}${counts[name]}`);
}

/** Such as "2026-12-24 at 08:15 UTC". */
function timeOf(madeAt: string): string {
  const iso = new Date(madeAt).toISOString();
  return `${iso.slice(0, 10)} at ${iso.slice(11, 16)} UTC`;
}

async function run({ paths, env, readFile, connect, ask, say }: RestoreCommandDeps) {
  const [path, another] = paths;
  if (path === undefined || another !== undefined) return NO_FILE;

  const urlSetting = env.RESTORE_PROJECT_URL?.trim();
  const secretKey = env.RESTORE_SECRET_KEY?.trim();
  if (!urlSetting || !secretKey) return NO_SETTINGS;
  const project = projectFrom(urlSetting);
  if (project === null) return WRONG_URL;
  if (!secretKey.startsWith("sb_secret_")) return WRONG_KEY;

  const bytes = await readFile(path).catch(() => null);
  if (bytes === null) return NOT_READ;
  const backup = readBackup(bytes);
  if (!backup.ok) return backup.message;

  say(`Backup made ${timeOf(backup.data.madeAt)}. Rows in it:`);
  countLines(backup.data.counts).forEach(say);
  if (!backup.hasChecksum) say(NO_CHECKSUM);

  const result = await restoreBackup(connect(project.url, secretKey), backup.data, async () => {
    say("");
    say(`The project is empty. ${project.label}`);
    const answer = await ask(`Type ${GO} to write the backup into this project: `);
    return answer.trim().toLowerCase() === GO;
  });
  if (!result.ok) return result.message;

  say("Restore finished. Rows now in the project:");
  countLines(result.counts).forEach(say);
  return null;
}

/**
 * Restores the named backup into the project the environment names. Says only
 * fixed words, counts, an error's code and four letters of the project's ID:
 * never a row, the URL, the key or an error's own words, which could quote one.
 * Gives whether it all worked.
 */
export async function restoreCommand(deps: RestoreCommandDeps): Promise<boolean> {
  // restoreBackup answers for its own failures, so a throw comes from before any write.
  const problem = await run(deps).catch(() => NOT_STARTED);
  if (problem !== null) deps.say(problem);
  return problem === null;
}
