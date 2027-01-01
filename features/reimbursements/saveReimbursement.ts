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
  /**
   * The payments chosen, which replace the stored ones. Empty means none was chosen
   * on purpose. Null means the owner chose nothing, so a row that's a reimbursement
   * already keeps its links.
   */
  links: readonly LinkPart[] | null;
  /**
   * What else Edit Row changed. `hidden` is there whenever the row ends up hidden,
   * changed or not, because the save has to show it in between.
   */
  edit?: Pick<RowEdit, "label" | "hidden" | "trip">;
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
    "This row wasn't saved as a reimbursement, because it was hidden or made part of a transfer since. Reload the page to check the row, then try again.",
  "row-split":
    "This row wasn't saved as a reimbursement, because it's split into parts. You can see them on Transactions.",
  failed: "The reimbursement wasn't saved. Try again.",
};

const NOT_HIDDEN: Failure = {
  ok: false,
  message:
    "The reimbursement was saved, but the row wasn't hidden, so it's showing now. Try again.",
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
    (links === null || (Array.isArray(links) && links.every(isAcceptedLink))) &&
    isAcceptedEdit(edit) &&
    Object.keys(edit).every((field) => ["label", "hidden", "trip"].includes(field))
  );
}

/** The writes that go before the function, and what each one leaves if it's refused. */
function firstWrites(
  { label, hidden, trip }: NonNullable<ReimbursementSave["edit"]>,
  paired: boolean,
) {
  const edit: RowEdit = {
    ...(label === undefined ? {} : { label }),
    ...(trip === undefined ? {} : { trip }),
    ...(hidden === undefined ? {} : { hidden: false }),
    // Clears the pair from both rows.
    ...(paired ? { type: null } : {}),
  };
  const done = [
    ...(paired ? ["The row's pair was removed."] : []),
    ...(label === undefined ? [] : ["The row's label was saved."]),
    ...(trip === undefined ? [] : ["The row's trip was saved."]),
    ...(hidden === undefined ? [] : ["The row is showing now."]),
  ];
  return { edit, done };
}

/**
 * Makes a row a reimbursement with these links, and saves what else Edit Row
 * changed. `set_reimbursement` refuses a hidden row and one in a transfer pair, so
 * the label and the trip go first, with showing the row and removing its pair, and
 * hiding goes last. A row that ends up hidden is always shown first, so sending the same save
 * again after a lost reply works too.
 */
export async function saveReimbursement(
  { rows, reimbursements }: { rows: RowEditStore; reimbursements: ReimbursementStore },
  id: string,
  save: ReimbursementSave,
): Promise<ActionResult> {
  if (!isAcceptedSave(id, save)) return NOT_SAVED;
  const { links, edit = {}, shown } = save;

  // Read only when what's stored now decides something.
  const reads = links === null || shown?.paired === true;
  const stored = reads ? await rows.read(id) : undefined;
  if (stored === null) return NOT_SAVED;
  if (links === null && stored?.type === "reimbursement") return editRow(rows, id, edit, shown);

  const first = firstWrites(edit, typeof stored?.transfer_pair_id === "string");
  if (first.done.length > 0) {
    const edited = await editRow(rows, id, first.edit, shown);
    if (!edited.ok) return edited;
  }

  const result = await reimbursements.set(id, links ?? []);
  if (result !== "done") {
    return { ok: false, message: [REFUSED[result], ...first.done].join(" ") };
  }

  if (edit.hidden !== true) return { ok: true };
  const now: ShownRow = { type: "reimbursement", categoryId: null, paired: false };
  return (await editRow(rows, id, { hidden: true }, now)).ok ? { ok: true } : NOT_HIDDEN;
}
