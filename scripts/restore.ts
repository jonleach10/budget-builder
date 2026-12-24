import { readFile } from "node:fs/promises";
import { createInterface } from "node:readline/promises";
import { createClient } from "@supabase/supabase-js";
import { restoreCommand } from "../features/data/restoreCommand.ts";

/**
 * `npm run restore -- <backup file>`, for the owner alone. It loads a backup
 * into a new Supabase project, with that project's URL and secret key in
 * RESTORE_PROJECT_URL and RESTORE_SECRET_KEY. The names aren't the app's own,
 * so the live project's settings are never picked up. docs/restore.md has the steps.
 */

/** Gives "" if the input ends without an answer, which stops the restore. */
async function ask(question: string): Promise<string> {
  const lines = createInterface({ input: process.stdin, output: process.stdout });
  const ended = new Promise<string>((resolve) => lines.once("close", () => resolve("")));
  try {
    return await Promise.race([lines.question(question), ended]);
  } finally {
    lines.close();
  }
}

const restored = await restoreCommand({
  paths: process.argv.slice(2),
  env: process.env,
  readFile,
  connect: (url, secretKey) =>
    createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } }),
  ask,
  say: (line) => console.log(line),
});
process.exitCode = restored ? 0 : 1;
