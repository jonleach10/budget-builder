import { crc32 } from "node:zlib";
import { unzipSync } from "fflate";
import {
  BACKUP_DATA_FILE,
  BACKUP_FORMAT_VERSION,
  BACKUP_TABLES,
  type BackupData,
} from "./backupFormat.ts";

/** A refusal's message is fixed text, or fixed text and a format number, so it never holds row data. */
export type ReadBackupResult =
  | {
      ok: true;
      data: BackupData;
      /** Whether a checksum showed that nothing in the file has changed. Only the zip has one. */
      hasChecksum: boolean;
    }
  | { ok: false; message: string };

const DAMAGED =
  "This backup file is damaged or incomplete, so nothing was restored. Try another backup.";

function otherFormat(version: number): string {
  const next =
    version < BACKUP_FORMAT_VERSION
      ? 'Follow "Restore an older backup" in docs/restore.md.'
      : "Get the newest code with step 3 in docs/restore.md, then run the restore again.";
  return `This backup is in format ${version} and this script restores format ${BACKUP_FORMAT_VERSION}, so nothing was restored. ${next}`;
}

/** Each column that names a row in another table, and that table. */
const LINKS = {
  account_id: "accounts",
  category_id: "categories",
  suggested_category_id: "categories",
  trip_id: "trips",
  trip_category_id: "trip_categories",
  reimbursement_id: "transactions",
  payment_id: "transactions",
  transaction_id: "transactions",
} as const;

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
  const end = zip.lastIndexOf("PK\x05\x06");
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
  const tables = rows as Readonly<Record<string, readonly Fields[]>>;
  // A restore gives every row to one new login, so rows of two owners would be mixed for good.
  const owners = names.flatMap((name) => tables[name].map((row) => row.user_id));
  return new Set(owners).size === 1 && linksHold(tables) && splitsAddUp(tables);
}

/**
 * Whether everything a row names, such as its account or its trip, is in the file. The database
 * would refuse one that isn't, but only partway through a restore. Transfer
 * pairs aren't checked, because the app can store half of one.
 */
function linksHold(tables: Readonly<Record<string, readonly Fields[]>>): boolean {
  return Object.entries(LINKS).every(([column, target]) => {
    const ids = new Set(tables[target].map((row) => row.id));
    return Object.values(tables)
      .flat()
      .every((row) => row[column] === undefined || row[column] === null || ids.has(row[column]));
  });
}

/**
 * Whether every split row has two or more parts, all with its sign, that add up
 * to it, and no other row has any. The database leaves this check to the restore,
 * because rows and parts go in by separate requests.
 */
function splitsAddUp(tables: Readonly<Record<string, readonly Fields[]>>): boolean {
  const partsOf = Map.groupBy(tables.transaction_parts, (part) => part.transaction_id);
  return tables.transactions.every((row) => {
    const parts = partsOf.get(row.id) ?? [];
    if (row.type !== "split") return parts.length === 0;
    const amounts = parts.map((part) => Number(part.amount_minor));
    return (
      amounts.length >= 2 &&
      amounts.every((amount) => Math.sign(amount) === Math.sign(Number(row.amount_minor))) &&
      amounts.reduce((sum, amount) => sum + amount, 0) === row.amount_minor
    );
  });
}

/**
 * Checks a backup file and gives what it holds, or a refusal. Takes the zip
 * Settings downloads, or the `data.json` from inside it: Safari unzips a
 * download by itself unless that's turned off, and then only the folder is left.
 */
export function readBackup(bytes: Uint8Array): ReadBackupResult {
  const hasChecksum = isZip(bytes);
  let file: unknown;
  try {
    const json = hasChecksum ? exactCopyIn(bytes) : bytes;
    file = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(json));
  } catch {
    // The error can quote the file, so it goes no further.
    return { ok: false, message: DAMAGED };
  }

  const version = isFields(file) ? file.formatVersion : undefined;
  if (typeof version !== "number" || !Number.isSafeInteger(version)) {
    return { ok: false, message: DAMAGED };
  }
  if (version !== BACKUP_FORMAT_VERSION) return { ok: false, message: otherFormat(version) };
  if (!isFields(file) || !isWhole(file)) return { ok: false, message: DAMAGED };
  return { ok: true, data: file as unknown as BackupData, hasChecksum };
}
