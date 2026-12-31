import Papa from "papaparse";
import { formatPlainAmount } from "@/lib/money";
import { BACKUP_TABLES, type BackupRow, type BackupTableName } from "./backupFormat";

/** Each column of minor units, with the column that holds its currency. */
export const MONEY_COLUMNS: Partial<
  Record<BackupTableName, Readonly<Record<string, string>>>
> = {
  transactions: {
    amount_minor: "currency",
    original_amount_minor: "original_currency",
    balance_minor: "currency",
    base_amount_minor: "base_currency",
  },
  budget_amounts: { amount_minor: "currency" },
  savings_balances: { amount_minor: "currency" },
  trip_categories: { planned_minor: "currency" },
  reimbursement_links: { amount_minor: "currency", counted_minor: "counted_currency" },
  transaction_parts: { amount_minor: "currency" },
};

/** Without this, Excel reads a CSV's umlauts and euro signs as other characters. */
const BYTE_ORDER_MARK = "\uFEFF";

/**
 * Text a spreadsheet could run as a formula: a first character that starts one,
 * full-width forms and leading spaces included. A plain negative number, such as
 * an amount, is only a number, so it's left alone.
 */
const FORMULA_LIKE =
  /^(?!-\d+(?:\.\d+)?$)(?:[\t\r\n]|\s*[=+\-@\uFF1D\uFF0B\uFF0D\uFF20])/;

type CsvColumn = { heading: string; read: (row: BackupRow) => string };

function text(value: BackupRow[string]): string {
  return value === null ? "" : String(value);
}

/** Worked out from the digits, so the amount never passes through a float. */
function decimal(minor: BackupRow[string], currency: BackupRow[string]): string {
  if (minor === null) return "";
  return formatPlainAmount({ minor: Number(minor), currency: String(currency) });
}

/**
 * The table's columns, with minor units as a decimal and its currency beside it.
 * A balance shares the row's currency, which stands further away, so it gets a
 * copy of it.
 */
function csvColumns(table: BackupTableName): CsvColumn[] {
  const columns: readonly string[] =
    BACKUP_TABLES.find(({ name }) => name === table)?.columns ?? [];

  return columns.flatMap((column, index) => {
    const currency = MONEY_COLUMNS[table]?.[column];
    if (currency === undefined) {
      return [{ heading: column, read: (row) => text(row[column]) }];
    }

    const name = column.replace(/_minor$/, "");
    const amount: CsvColumn = {
      heading: name,
      read: (row) => decimal(row[column], row[currency]),
    };
    if (columns[index + 1] === currency) return [amount];
    return [
      amount,
      {
        heading: `${name}_currency`,
        read: (row) => (row[column] === null ? "" : text(row[currency])),
      },
    ];
  });
}

/** One table as a CSV to read in a spreadsheet. Restoring uses the exact copy instead. */
export function tableCsv(table: BackupTableName, rows: readonly BackupRow[]): string {
  const columns = csvColumns(table);
  return (
    BYTE_ORDER_MARK +
    Papa.unparse(
      {
        fields: columns.map(({ heading }) => heading),
        data: rows.map((row) => columns.map(({ read }) => read(row))),
      },
      { escapeFormulae: FORMULA_LIKE },
    )
  );
}
