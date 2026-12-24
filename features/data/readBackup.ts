import { crc32 } from "node:zlib";
import { unzipSync } from "fflate";
import {
  BACKUP_DATA_FILE,
  BACKUP_FORMAT_VERSION,
  BACKUP_TABLES,
  type BackupData,
} from "./backupFormat.ts";

/** A refusal's message is always one of the fixed texts here, so it never holds row data. */
export type ReadBackupResult =
  | { ok: true; data: BackupData }
  | { ok: false; message: string };

const DAMAGED =
  "This backup file is damaged or incomplete, so nothing was restored. Try another backup.";

const UNKNOWN_VERSION =
  "This backup has a format version this script can't restore, so nothing was restored. Use the version of the repo that made the backup.";

type Fields = Readonly<Record<string, unknown>>;

function isFields(value: unknown): value is Fields {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasExactly(fields: Fields, names: readonly string[]): boolean {
  return (
    Object.keys(fields).length === names.length &&
    names.every((name) => Object.hasOwn(fields, name))
  );
}

function isZip(bytes: Uint8Array): boolean {
  return bytes[0] === 0x50 && bytes[1] === 0x4b;
}

/** The checksum the zip's own list of files holds for the exact copy, or null. */
function listedChecksum(zip: Buffer): number | null {
  // The record at the end says how many files the list holds, and where it starts.
  const end = zip.lastIndexOf("PK\x05\x06", undefined, "latin1");
  const count = zip.readUInt16LE(end + 10);
  let at = zip.readUInt32LE(end + 16);
  for (let index = 0; index < count; index += 1) {
    const nameLength = zip.readUInt16LE(at + 28);
    const name = zip.toString("utf8", at + 46, at + 46 + nameLength);
    if (name === BACKUP_DATA_FILE) return zip.readUInt32LE(at + 16);
    at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  return null;
}

/** The exact copy's bytes, from the zip. Throws unless they're whole. */
function exactCopyIn(zip: Uint8Array): Uint8Array {
  const files = unzipSync(zip, { filter: ({ name }) => name === BACKUP_DATA_FILE });
  const bytes = files[BACKUP_DATA_FILE];
  // fflate unzips without comparing checksums, so a changed digit would pass.
  const listed = listedChecksum(Buffer.from(zip.buffer, zip.byteOffset, zip.byteLength));
  if (bytes === undefined || listed !== crc32(bytes)) {
    throw new Error("The zip's exact copy is missing or changed.");
  }
  return bytes;
}

/** One table's rows: as many as its count, each with every column and nothing else. */
function isWholeTable(rows: unknown, count: unknown, columns: readonly string[]): boolean {
  return (
    Array.isArray(rows) &&
    rows.length === count &&
    rows.every(
      (row) =>
        isFields(row) &&
        hasExactly(row, columns) &&
        Object.values(row).every((value) => value === null || typeof value !== "object"),
    )
  );
}

function isWhole(file: Fields): boolean {
  const { madeAt, counts, rows } = file;
  const names = BACKUP_TABLES.map(({ name }) => name);
  if (typeof madeAt !== "string" || Number.isNaN(Date.parse(madeAt))) return false;
  if (!isFields(counts) || !hasExactly(counts, names)) return false;
  if (!isFields(rows) || !hasExactly(rows, names)) return false;
  if (!BACKUP_TABLES.every(({ name, columns }) => isWholeTable(rows[name], counts[name], columns))) {
    return false;
  }
  // A restore gives every row to one new login, so rows of two owners would be mixed for good.
  const owners = names.flatMap((name) => (rows[name] as Fields[]).map((row) => row.user_id));
  return new Set(owners).size === 1;
}

/**
 * Checks a backup file and gives what it holds, or a refusal. Takes the zip
 * Settings downloads, or the `data.json` from inside it: Safari unzips a
 * download by itself unless that's turned off, and then only the folder is left.
 */
export function readBackup(bytes: Uint8Array): ReadBackupResult {
  let file: unknown;
  try {
    const json = isZip(bytes) ? exactCopyIn(bytes) : bytes;
    file = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(json));
  } catch {
    // The error can quote the file, so it goes no further.
    return { ok: false, message: DAMAGED };
  }

  if (!isFields(file) || typeof file.formatVersion !== "number") {
    return { ok: false, message: DAMAGED };
  }
  if (file.formatVersion !== BACKUP_FORMAT_VERSION) {
    return { ok: false, message: UNKNOWN_VERSION };
  }
  if (!isWhole(file)) return { ok: false, message: DAMAGED };
  return { ok: true, data: file as unknown as BackupData };
}
