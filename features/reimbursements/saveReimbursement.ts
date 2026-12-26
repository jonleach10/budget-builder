import { isStoredId } from "@/features/import/storedTransactions";
import {
  editRow,
  isAcceptedEdit,
  type RowEdit,
  type RowEditStore,
  type ShownRow,
} from "@/features/transactions/rowEdits";
import type { ActionResult } from "@/lib/actionResult";
import type { LinkPart } from "./countedAmounts";
import type { Refusal, ReimbursementStore } from "./reimbursementStore";

export type ReimbursementSave = {
  links: readonly LinkPart[];
  /** What else Edit Row changed: the label and Hidden. */
  edit?: Pick<RowEdit, "label" | "hidden">;
  /** The row as the screen showed it. */
  shown?: ShownRow;
};

type Failure = Extract<ActionResult, { ok: false }>;

const NOT_SAVED: Failure = { ok: false, message: "This row wasn't saved. Try again." };

const REFUSED: Record<Refusal | "failed", string> = {
  "parts-too-large":
    "The reimbursement wasn't linked. The parts add up to more than the payment or the reimbursement. Change the parts, then try again.",
  "payment-changed":
    "The reimbursement wasn't linked. A selected payment is hidden, deleted or no longer Spending. Choose another payment, then try again.",
  "row-unfit":
    "This row wasn't saved as a reimbursement, because it's hidden or part of a transfer. Reload the page to check the row, then try again.",
  failed: NOT_SAVED.message,
};

const PARTLY_SAVED = " Part of this edit was saved.";

const NOT_HIDDEN: Failure = {
  ok: false,
  message: "The reimbursement was saved, but the row wasn't hidden. Try again.",
};

const isPart = (value: unknown) => Number.isSafeInteger(value) && Number(value) > 0;

function isAcceptedLink(link: LinkPart): boolean {
  return (
    typeof link === "object" &&
    link !== null &&
    isStoredId(link.paymentId) &&
    isPart(link.amountMinor) &&
    isPart(link.countedMinor)
  );
}

/** A server action can be sent anything, so this checks more than the types do. */
function isAcceptedSave(id: string, save: ReimbursementSave): boolean {
  if (!isStoredId(id) || typeof save !== "object" || save === null) return false;

  const { links, edit = {} } = save;
  return (
    Array.isArray(links) &&
    links.every(isAcceptedLink) &&
    isAcceptedEdit(edit) &&
    Object.keys(edit).every((field) => field === "label" || field === "hidden")
  );
}

/**
 * Makes a row a reimbursement with these links, and saves what else Edit Row
 * changed. `set_reimbursement` refuses a hidden row and one in a transfer pair, so
 * showing the row and removing its pair go before it, with the label, and hiding
 * goes after it. Sending the same save again is safe: each step writes the same.
 */
export async function saveReimbursement(
  { rows, reimbursements }: { rows: RowEditStore; reimbursements: ReimbursementStore },
  id: string,
  save: ReimbursementSave,
): Promise<ActionResult> {
  if (!isAcceptedSave(id, save)) return NOT_SAVED;
  const { links, edit = {}, shown } = save;
  const { hidden, ...rest } = edit;

  const first: RowEdit = {
    ...rest,
    ...(hidden === false ? { hidden } : {}),
    // Clears the pair from both rows.
    ...(shown?.paired === true ? { type: null } : {}),
  };
  const editsFirst = Object.keys(first).length > 0;
  if (editsFirst) {
    const edited = await editRow(rows, id, first, shown);
    if (!edited.ok) return edited;
  }

  const result = await reimbursements.set(id, links);
  if (result !== "done") {
    return { ok: false, message: `${REFUSED[result]}${editsFirst ? PARTLY_SAVED : ""}` };
  }

  if (hidden !== true) return { ok: true };
  const now: ShownRow = { type: "reimbursement", categoryId: null, paired: false };
  return (await editRow(rows, id, { hidden }, now)).ok ? { ok: true } : NOT_HIDDEN;
}
