import type { SupabaseClient } from "@supabase/supabase-js";
import type { Country } from "@/features/budget/budget";
import type { Reporter } from "@/features/monitoring/reporter";
import type { RuleRow } from "@/features/rules/rules";
import type { Countries } from "@/features/settings/countries";
import { shownCountries } from "@/features/settings/shownCountries";
import { DatabaseError } from "@/lib/databaseError";
import {
  classifyImport,
  storedRowWindow,
  type ClassifiedImport,
} from "./classifyImport";
import { readConfirmedRows, type ConfirmedRow } from "./confirmedRows";
import { StatementError } from "./errors";
import { sha256Hex } from "./fingerprint";
import { failureMessage, FileRefused, NO_FILES } from "./importMessages";
import {
  readImportAccounts,
  readImportCategories,
  readImportRules,
  readSavedRates,
  type ImportCategory,
} from "./importStore";
import { parseStatement, statementFormat } from "./parseStatement";
import {
  prepareImport,
  storableRows,
  summarizeImport,
  type ImportSummary,
  type StoredCounts,
} from "./prepareImport";
import { readStoredTransactions } from "./storedTransactions";
import type { Account, ParsedStatement, StatementFormat } from "./types";
import { uploadRefusal } from "./uploadLimit";

/** The part of a browser `File` an import reads. */
export type StatementFile = Pick<File, "name" | "size" | "text">;

export type ImportStatementsInput = {
  files: readonly StatementFile[];
  /** The session's client, so row-level security applies to every read and write. */
  client: SupabaseClient;
  fetch: typeof globalThis.fetch;
  /** Hears about a failure that means something broke, before its message is returned. */
  report: Reporter;
  /** The current date, as YYYY-MM-DD. */
  today: string;
  /**
   * The owner's countries. US Only refuses a German bank's statement. Leaving
   * them out accepts every bank, as before the setting.
   */
  countries?: Countries | null;
};

const COUNTRY_OF_FORMAT: Record<StatementFormat, Country> = {
  "chase-bank": "US",
  "chase-card": "US",
  commerzbank: "DE",
};

export type ImportResult =
  | { ok: true; summary: ImportSummary; fileCount: number }
  | { ok: false; message: string };

/**
 * A German bank's file is refused before its account is looked up, so with US
 * Only it gets the same message whether or not the owner has that account.
 */
async function parseFile(
  file: StatementFile,
  accounts: readonly Account[],
  countries: Countries | null,
): Promise<ParsedStatement> {
  try {
    const text = await file.text();
    const format = statementFormat(text);
    if (
      format !== null &&
      !shownCountries(countries).includes(COUNTRY_OF_FORMAT[format])
    ) {
      throw new StatementError("german-accounts-off");
    }
    return await parseStatement({
      fileName: file.name,
      text,
      accounts,
      hash: sha256Hex,
    });
  } catch (error) {
    if (error instanceof StatementError) {
      throw new FileRefused(file.name, error, countries);
    }
    throw error;
  }
}

/** In order, so the first bad file is the one the screen names. */
async function parseFiles(
  files: readonly StatementFile[],
  accounts: readonly Account[],
  countries: Countries | null,
): Promise<ParsedStatement[]> {
  const statements: ParsedStatement[] = [];
  for (const file of files) {
    statements.push(await parseFile(file, accounts, countries));
  }
  return statements;
}

type History = {
  rules: RuleRow[];
  categories: ImportCategory[];
  confirmed: ConfirmedRow[];
};

/**
 * Starts the reads classification needs whatever the files hold, so they run
 * while the accounts are read and the files parsed. They're awaited only when
 * a row is stored, so when none is, a failed read changes nothing.
 */
function startHistoryReads(client: SupabaseClient): Promise<History> {
  const reads = Promise.all([
    readImportRules(client),
    readImportCategories(client),
    readConfirmedRows(client),
  ]).then(([rules, categories, confirmed]) => ({ rules, categories, confirmed }));
  // Marks a failure as handled until it's awaited, or for good if it never is.
  reads.catch(() => {});
  return reads;
}

/**
 * Waits for both, then throws the first failure in argument order, so the
 * message doesn't depend on which request answered first.
 */
async function bothInOrder<A, B>(
  first: Promise<A>,
  second: Promise<B>,
): Promise<[A, B]> {
  const [a, b] = await Promise.allSettled([first, second]);
  if (a.status === "rejected") throw a.reason;
  if (b.status === "rejected") throw b.reason;
  return [a.value, b.value];
}

/**
 * Reads come in three rounds: accounts with the history classification needs,
 * then saved rates with the stored rows near the upload's dates, then the one
 * write. A rate fetch, when one is needed, adds a round after saved rates.
 * Failures still surface in the order the steps run: accounts, the files,
 * rates, then the reads for classification.
 */
async function storeFiles({
  files,
  client,
  fetch,
  today,
  countries = null,
}: ImportStatementsInput): Promise<ImportResult> {
  const history = startHistoryReads(client);
  const accounts = await readImportAccounts(client);
  const statements = await parseFiles(files, accounts, countries);

  const window = storedRowWindow(storableRows(statements, today));
  const [prepared, storedNearby] = await bothInOrder(
    prepareImport({
      statements,
      readSavedRates: readSavedRates(client),
      fetch,
      today,
    }),
    window === null
      ? Promise.resolve([])
      : readStoredTransactions(client, window),
  );
  const { rows, transactions, rates, ignoredPendingCount } = prepared;

  const { decisions, pairs }: ClassifiedImport =
    window === null
      ? { decisions: [], pairs: [] }
      : classifyImport({
          transactions,
          storedNearby,
          accounts,
          ...(await history),
        });

  const { data, error } = await client.rpc("import_transactions", {
    p_rows: rows.map((row, index) => ({ ...row, ...decisions[index] })),
    p_rates: rates,
    p_pairs: pairs,
  });
  // The reply's own error stays here, because it can quote a row.
  if (error || data === null) throw new DatabaseError("import-transactions");

  return {
    ok: true,
    fileCount: files.length,
    summary: summarizeImport(data as StoredCounts, ignoredPendingCount),
  };
}

/**
 * Stores a whole upload or none of it. Every file is parsed and every rate found
 * before the one write, and `import_transactions` is a single transaction.
 * Files stay in memory. Never throws, so a caller has no error to log: `report`
 * hears about it instead, and a result's message holds no row data.
 */
export async function importStatements(
  input: ImportStatementsInput,
): Promise<ImportResult> {
  const { files } = input;
  if (files.length === 0) return { ok: false, message: NO_FILES };

  const refusal = uploadRefusal(files.map((file) => file.size));
  if (refusal !== null) return { ok: false, message: refusal };

  try {
    return await storeFiles(input);
  } catch (error) {
    input.report(error instanceof FileRefused ? error.refusal : error);
    return { ok: false, message: failureMessage(error) };
  }
}
