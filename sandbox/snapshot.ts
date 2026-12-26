import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  HAS_SNAPSHOT_SQL,
  restoreSql,
  SNAPSHOT_FILES_SQL,
  SNAPSHOT_KEY_SQL,
  type SnapshotFile,
  snapshotSql,
} from "./snapshotSql.ts";
import { SANDBOX_USERS } from "./users.ts";

/**
 * Lets sandbox:flows put the seeded rows back in about a second, instead of a
 * database reset and a reseed through the import. The snapshot lives in the
 * local database itself, so any reset drops it, and it holds a key made from
 * the day and every file the seed's rows depend on: a snapshot made by other
 * code, or on another day, is never restored. Runs through `docker exec` on
 * the sandbox's own database container, which only exists on this machine.
 */

const DB_CONTAINER = "supabase_db_budget-builder-sandbox";

/** Bump to retire every snapshot taken before a change to how they're taken. */
const SNAPSHOT_FORMAT = "1";

/** What the seed's rows come from: its own code, the app's import, the schema and the libraries. */
const SEED_INPUT_ROOTS = ["features", "lib", "supabase/migrations", "sandbox", "package-lock.json"];

/** Which flows GitHub runs on which machine. It changes with the flow tests, and no row comes from it. */
const SHARD_FILES = ["sandbox/shards.ts", "sandbox/shardCli.ts"];

/** Files that can't change the seeded rows, such as tests, flows, notes, and the seed's own outputs. */
export function isSeedInput(path: string): boolean {
  if (SHARD_FILES.includes(path)) return false;
  const parts = path.split("/");
  if (parts.some((part) => part.startsWith(".") || part === "node_modules")) return false;
  if (path.startsWith("sandbox/flows/")) return false;
  return !/\.(test|spec)\.tsx?$/.test(path) && !path.endsWith(".md");
}

function filesUnder(path: string): string[] {
  if (!existsSync(path)) return [];
  if (!statSync(path).isDirectory()) return [path];
  return readdirSync(path, { withFileTypes: true }).flatMap((entry) => {
    const child = join(path, entry.name);
    // The sandbox's migrations folder links to supabase/migrations, read once already.
    if (entry.isSymbolicLink()) return [];
    return entry.isDirectory() ? filesUnder(child) : [child];
  });
}

export function seedInputs(): SnapshotFile[] {
  return SEED_INPUT_ROOTS.flatMap(filesUnder)
    .filter(isSeedInput)
    .sort()
    .map((path) => ({ path, content: readFileSync(path, "utf8") }));
}

/** The seed's months run up to `today`, so the day is part of the key. */
export function seedKey(today: string, inputs: readonly SnapshotFile[]): string {
  const hash = createHash("sha256");
  hash.update(`format ${SNAPSHOT_FORMAT}\0day ${today}\0`);
  for (const { path, content } of inputs) hash.update(`${path}\0${content}\0`);
  return hash.digest("hex");
}

/** The day as the seed reads it. */
export function seedDay(): string {
  return new Date().toLocaleDateString("en-CA");
}

/** The only files a restore writes: the fake users' TOTP secrets, which the seed writes. */
const SEED_FILES = SANDBOX_USERS.map(({ totpFile }) => totpFile);

export function psql(sql: string): string {
  return execFileSync(
    "docker",
    ["exec", DB_CONTAINER, "psql", "-U", "supabase_admin", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-Atq", "-c", sql],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 },
  );
}

/** Copies the freshly seeded rows, with the TOTP secrets the seed wrote. */
export function takeSnapshot(key: string): void {
  const files = SEED_FILES.filter(existsSync).map((path) => ({ path, content: readFileSync(path, "utf8") }));
  psql(snapshotSql(key, files));
}

/** The key of the snapshot the database holds, or null if it holds none. */
export function snapshotKey(): string | null {
  if (psql(HAS_SNAPSHOT_SQL).trim() !== "t") return null;
  return psql(SNAPSHOT_KEY_SQL).trim() || null;
}

/** Parses SNAPSHOT_FILES_SQL's output, keeping only the files the seed writes. */
export function seedFilesFrom(output: string): SnapshotFile[] {
  return output
    .split("\n")
    .filter((line) => line.includes("\t"))
    .map((line) => {
      const tab = line.indexOf("\t");
      return { path: line.slice(0, tab), content: line.slice(tab + 1) };
    })
    .filter(({ path }) => SEED_FILES.includes(path));
}

/**
 * Puts the snapshot's rows back, checked against the seed's checksums, and
 * writes the TOTP secrets that match its authenticators. Throws if the restore
 * fails or doesn't match, having changed nothing.
 */
export function restoreSnapshot(): void {
  const files = seedFilesFrom(psql(SNAPSHOT_FILES_SQL));
  psql(restoreSql());
  for (const { path, content } of files) writeFileSync(path, content);
}
