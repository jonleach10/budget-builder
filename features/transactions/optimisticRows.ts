import { needsReview } from "@/features/categorize/needsReview";
import type { LinkPart } from "@/features/reimbursements/countedAmounts";
import { TYPE_OPTIONS } from "@/features/rules/rules";
import {
  changesFor,
  IN_REVIEW,
  isAcceptedEdit,
  typeAfter,
  type RowEdit,
  type RowState,
} from "./rowEdits";
import { rowTitle } from "./rowTitle";
import type { TransactionLine } from "./transactionsScreenData";

/** A save the owner just sent from Edit Row, with `links` when it's a reimbursement. */
export type RowEditChange = { id: string; edit: RowEdit; links?: readonly LinkPart[] };

type Named = readonly { id: string; name: string }[];

const TYPE_LABELS = new Map(TYPE_OPTIONS.map(({ value, label }) => [value, label]));

/**
 * The line as `editRow` will leave it, worked out with the same change logic:
 * a category makes the row spending, a type other than spending clears the
 * category, a label lives beside the bank text, and a type change on a paired
 * row first sends it back to review with no pair. An edit `editRow` would
 * refuse changes nothing. The other row of a broken pair isn't on the line,
 * so it changes when the server's rows arrive. So do links that a new type or
 * unhiding brings back: a link stops counting at once, and the server knows
 * which ones count again.
 */
export function editedLine(
  line: TransactionLine,
  edit: RowEdit,
  categories: Named,
): TransactionLine {
  if (!isAcceptedEdit(edit)) return line;

  // Only whether there's a pair matters here, not which one.
  const row: RowState = {
    type: line.type,
    category_id: line.categoryId,
    transfer_pair_id: line.paired ? "paired" : null,
  };
  const breaksPair = line.paired && typeAfter(row, edit) !== row.type;
  const start = breaksPair ? IN_REVIEW : row;
  const changes = changesFor(start, edit);

  const type = changes.type === undefined ? start.type : changes.type;
  const categoryId =
    changes.category_id === undefined ? start.category_id : changes.category_id;
  const category =
    categoryId === null
      ? null
      : (categories.find(({ id }) => id === categoryId)?.name ?? null);
  const hidden = changes.hidden ?? line.hidden;
  const note =
    changes.note === undefined
      ? line.bankText === null
        ? null
        : line.title
      : changes.note;

  return {
    ...line,
    ...rowTitle({ note, description: line.bankText ?? line.title }),
    type,
    typeLabel: type === null ? null : (TYPE_LABELS.get(type) ?? null),
    categoryId,
    category,
    needsReview: needsReview({ hidden, type, category }),
    paired: breaksPair ? false : line.paired,
    pairedWith: breaksPair ? null : line.pairedWith,
    links: type === line.type && hidden === line.hidden ? line.links : null,
    hidden,
  };
}

/** As `set_reimbursement` leaves it. What it pays back shows once the server's rows arrive. */
function asReimbursement(line: TransactionLine): TransactionLine {
  const type = "reimbursement";
  return {
    ...line,
    type,
    typeLabel: TYPE_LABELS.get(type) ?? null,
    categoryId: null,
    category: null,
    needsReview: false,
    paired: false,
    pairedWith: null,
    links: null,
  };
}

/**
 * The month's lines with a sent edit applied. The lines given are never
 * changed, so dropping the result is the whole undo.
 */
export function withRowEdit(
  lines: readonly TransactionLine[],
  { id, edit, links }: RowEditChange,
  categories: Named,
): TransactionLine[] {
  return lines.map((line) => {
    if (line.id !== id) return line;
    const edited = editedLine(line, edit, categories);
    return links === undefined ? edited : asReimbursement(edited);
  });
}
