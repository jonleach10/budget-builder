import type { LedgerRow } from "../rows";

type Counted = "counted" | "countedBase";

/** A row with no reimbursement: the bank's amounts count, unless a test gives others. */
export function unlinked(
  row: Omit<LedgerRow, Counted> & Partial<Pick<LedgerRow, Counted>>,
): LedgerRow {
  return { counted: row.amount, countedBase: row.base, ...row };
}
