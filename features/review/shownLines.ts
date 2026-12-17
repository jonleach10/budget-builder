import type { TransactionLine } from "@/features/transactions/transactionsScreenData";
import type { TransferMatch } from "./reviewInbox";

/**
 * What Possible Transfers and Possible Duplicates show of a row. They have no
 * Edit Row, so the page sends them only these fields: about half the bytes of
 * a whole line, which matters after a big import.
 */
export type ShownLine = Pick<
  TransactionLine,
  "id" | "title" | "bankText" | "date" | "account" | "amount" | "original"
>;

export type ShownMatch = Omit<TransferMatch, "rows"> & { rows: ShownLine[] };

export function shownLine({
  id,
  title,
  bankText,
  date,
  account,
  amount,
  original,
}: ShownLine): ShownLine {
  return { id, title, bankText, date, account, amount, original };
}

export function shownMatch({ rows, ...match }: TransferMatch): ShownMatch {
  return { ...match, rows: rows.map(shownLine) };
}
