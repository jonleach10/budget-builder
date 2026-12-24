import { FxError } from "@/features/fx/errors";
import type { Countries } from "@/features/settings/countries";
import { showsGermany } from "@/features/settings/shownCountries";
import type { StatementError } from "./errors";

const NOTHING_STORED = "Nothing was stored.";
const EXPORT_AGAIN = `${NOTHING_STORED} Export the file again, then import it.`;
const NO_RATES = `Exchange rates aren't available right now. ${NOTHING_STORED} Try again in a few minutes.`;

export const NO_FILES = "Choose at least one CSV file.";

const ADD_THE_ACCOUNT =
  "Add the account on Accounts with its last four digits, and keep a Chase file's original file name, then import it again.";

/** True for a message that asks to add an account, so the screen can link to Accounts. */
export function asksForAccount(message: string): boolean {
  return message.endsWith(ADD_THE_ACCOUNT);
}

/** Doesn't say nothing was stored, because a lost reply can't prove that. */
export const IMPORT_UNFINISHED =
  "The import didn't finish. Try again. Rows already stored are skipped.";

/** The banks Budget Builder imports from, which with US Only is Chase alone. */
function banks(countries: Countries | null): string {
  return showsGermany(countries) ? "Chase or Commerzbank" : "Chase";
}

/** The Import screen's subtitle. With US Only it names no German bank. */
export function importSubtitle(countries: Countries | null): string {
  const files = showsGermany(countries)
    ? "Add Chase and Commerzbank CSV files."
    : "Add Chase CSV files.";
  return `${files} Rows already stored are skipped, and the files aren't kept.`;
}

function placeIn(fileName: string, line?: number): string {
  return line === undefined ? fileName : `Line ${line} of ${fileName}`;
}

function fileMessage(
  fileName: string,
  { code, line }: StatementError,
  countries: Countries | null,
): string {
  switch (code) {
    case "unknown-format":
      return `${fileName} isn't a format Budget Builder can read. ${NOTHING_STORED} Export a CSV from ${banks(countries)}.`;
    case "german-accounts-off":
      return `${fileName} is a Commerzbank statement, and German accounts are off. ${NOTHING_STORED} To import it, switch to US and Germany under Countries in Settings, then import the file again.`;
    case "unknown-account":
      return `Budget Builder can't match ${fileName} to one account. ${NOTHING_STORED} ${ADD_THE_ACCOUNT}`;
    case "account-format-mismatch":
      return `${fileName} doesn't match the statement format set for its account. ${NOTHING_STORED} Check the account's format, then import the file again.`;
    case "mixed-accounts": {
      const where = line === undefined ? "" : `, starting at line ${line}`;
      return `${fileName} has rows from more than one account${where}. ${NOTHING_STORED} Export each account to its own file, then import them.`;
    }
    case "no-rows":
      return `${fileName} has no rows, so Budget Builder can't tell which account it's for. ${NOTHING_STORED} Remove the file from the list, then import again.`;
    case "malformed-row":
    case "invalid-date":
    case "invalid-amount":
      return `${placeIn(fileName, line)} can't be read. ${EXPORT_AGAIN}`;
    case "currency-mismatch":
      return `${placeIn(fileName, line)} isn't in the account's currency. ${NOTHING_STORED} Check the account's currency, then import the file again.`;
    case "balance-mismatch": {
      const where = line === undefined ? "" : ` at line ${line}`;
      return `The running balance in ${fileName} doesn't add up${where}, so rows may be missing. ${EXPORT_AGAIN}`;
    }
  }
}

/**
 * A `StatementError` with the file it came from, because one bad file stops the
 * whole upload and the screen has to say which. The text holds the file's name
 * and a line number, and no row data. `refusal` is what may be passed on,
 * because the file's name holds the account's last four digits.
 */
export class FileRefused extends Error {
  readonly refusal: StatementError;

  constructor(
    fileName: string,
    error: StatementError,
    countries: Countries | null,
  ) {
    super(fileMessage(fileName, error, countries));
    this.name = "FileRefused";
    this.refusal = error;
  }
}

/**
 * Only known failures get their own text. Anything else gets a fixed message,
 * because a database error can quote the row it failed on.
 */
export function failureMessage(error: unknown): string {
  if (error instanceof FileRefused) return error.message;
  if (error instanceof FxError) return NO_RATES;
  return IMPORT_UNFINISHED;
}
