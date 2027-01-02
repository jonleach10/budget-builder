import type { NoticeMessage } from "@/components/ui/notice";
import type { TransactionType } from "@/features/categorize/transactionType";
import { cleanLabel, type RowEdit } from "@/features/transactions/rowEdits";
import type { TransactionLine } from "@/features/transactions/transactionsScreenData";
import type { Suggestion } from "./reviewInbox";

/** What the owner picks for a group or a row. A blank category means none yet. */
export type Decision = { type: TransactionType; categoryId: string };

/** Spending with no category: the owner still has to choose one. */
export const START_DECISION: Decision = { type: "spending", categoryId: "" };

/** A category only means something under Spending, so changing type clears it. */
export function withDecisionType(
  decision: Decision,
  type: TransactionType,
): Decision {
  return { ...decision, type, categoryId: "" };
}

/**
 * The edit a finished decision makes, or null while spending has no category.
 * A category makes a row spending, so the type goes only when it isn't.
 */
export function decisionEdit({ type, categoryId }: Decision): RowEdit | null {
  if (type !== "spending") return { type };
  return categoryId === "" ? null : { categoryId };
}

export function acceptLabel(count: number): string {
  return count === 1
    ? "Accept 1 Row"
    : `Accept ${count.toLocaleString("en-US")} Rows`;
}

/**
 * What the notice says after Save Row or Set Type in the inbox. It takes the place of
 * any earlier notice, so a count from an earlier Accept can't read as this save's.
 */
export function rowSavedNotice(line: Pick<TransactionLine, "date">): {
  tone: "done";
  text: string;
} {
  return { tone: "done", text: `The row from ${line.date} was saved.` };
}

/** Use fills the category with the suggestion. It's hidden once that's done. */
export function showsUse(
  decision: Decision,
  suggestion: Suggestion | null,
): boolean {
  return (
    suggestion !== null &&
    decision.type === "spending" &&
    decision.categoryId !== suggestion.categoryId
  );
}

/** A refused save, and the row it was for. */
export type RefusedSave = { id: string; message: NoticeMessage };

/** Names the row by its bank text, because its card can be gone when this shows. */
export function refusedSave(line: TransactionLine, text: string): RefusedSave {
  const bankText = line.bankText ?? line.title;
  return {
    id: line.id,
    message: { tone: "error", text, ...(bankText === "" ? {} : { lead: bankText }) },
  };
}

/** What came of the saves since the last one was sent, oldest refusal first. */
export type SaveResults = { saved: NoticeMessage | null; refused: readonly RefusedSave[] };

export const NO_RESULTS: SaveResults = { saved: null, refused: [] };

/** Keeps the refusals beside it, because two rows can be saved at once. */
export function withSaved(results: SaveResults, saved: NoticeMessage): SaveResults {
  return { ...results, saved };
}

export function withRefused(results: SaveResults, refused: RefusedSave): SaveResults {
  return { saved: null, refused: [...results.refused, refused] };
}

/**
 * What the page says. A refused save whose card has left the list, such as a row that
 * was split in another tab, comes before a saved row, which shows by leaving. While a
 * refused row's card is there, the card says so itself.
 */
export function resultNotices(
  { saved, refused }: SaveResults,
  rows: readonly { line: { id: string } }[],
): readonly (NoticeMessage | null)[] {
  const gone = refused.filter(({ id }) => !rows.some(({ line }) => line.id === id));
  return gone.length > 0 ? gone.map(({ message }) => message) : [saved];
}

export type NoMerchantForm = Decision & { label: string };

export function noMerchantForm(line: TransactionLine): NoMerchantForm {
  return {
    label: line.bankText === null ? "" : line.title,
    type: line.type ?? "spending",
    categoryId: "",
  };
}

/**
 * What saving a No Merchant row sends, or null if nothing changed. A label can
 * be saved alone, so the owner can note a payee before choosing a category.
 */
export function noMerchantEdit(
  line: TransactionLine,
  form: NoMerchantForm,
): RowEdit | null {
  const decided = decisionEdit(form);
  const labelChanged =
    cleanLabel(form.label) !== cleanLabel(noMerchantForm(line).label);
  const edit: RowEdit = {
    ...(decided ?? {}),
    ...(labelChanged ? { label: form.label } : {}),
  };
  return Object.keys(edit).length === 0 ? null : edit;
}
