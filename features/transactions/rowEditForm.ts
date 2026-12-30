import type { TransactionType } from "@/features/categorize/transactionType";
import { TYPE_OPTIONS } from "@/features/rules/rules";
import {
  cleanLabel,
  EDIT_TYPE_OPTIONS,
  type RowEdit,
  type ShownRow,
} from "./rowEdits";
import type { TransactionLine } from "./transactionsScreenData";

/** Edit Row's fields. A blank type or category means the row has none. */
export type RowForm = {
  label: string;
  type: TransactionType | "";
  categoryId: string;
  hidden: boolean;
};

export function rowForm(line: TransactionLine): RowForm {
  return {
    label: line.bankText === null ? "" : line.title,
    type: line.type ?? "",
    categoryId: line.category === null ? "" : (line.categoryId ?? ""),
    hidden: line.hidden,
  };
}

/**
 * What an edit can write, and the row's own type when that's another one, so the
 * form shows it as it is. Leaving it chosen sends no type.
 */
export function typeChoices(line: TransactionLine, form: RowForm) {
  const own: readonly RowForm["type"][] = [line.type ?? "", form.type];
  return TYPE_OPTIONS.filter(
    (option) => EDIT_TYPE_OPTIONS.includes(option) || own.includes(option.value),
  );
}

/** A category only means something under Spending, so changing type clears it. */
export function withFormType(form: RowForm, type: RowForm["type"]): RowForm {
  return { ...form, type, categoryId: "" };
}

/**
 * What to compare the fields with when saving: `opened`, what they showed when
 * the dialog opened. A late reply can change `line` since, and a field the owner
 * left alone must not undo that. A field this dialog has already `sent` may be
 * stored by now, so it's compared with the row, and can be put back.
 */
export function comparedWith(
  opened: RowForm,
  line: TransactionLine,
  sent: RowEdit,
): RowForm {
  const now = rowForm(line);
  return {
    label: "label" in sent ? now.label : opened.label,
    type: "type" in sent ? now.type : opened.type,
    categoryId: "categoryId" in sent ? now.categoryId : opened.categoryId,
    hidden: "hidden" in sent ? now.hidden : opened.hidden,
  };
}

/**
 * Only what the owner changed, because the write path treats every field it's
 * given as a decision. Saving a label on a row a rule categorized leaves the
 * category out, so the row doesn't start counting as confirmed.
 */
export function editFrom(start: RowForm, form: RowForm): RowEdit {
  const { label, type, categoryId, hidden } = form;

  return {
    ...(type === start.type ? {} : { type: type === "" ? null : type }),
    ...(categoryId === start.categoryId
      ? {}
      : { categoryId: categoryId === "" ? null : categoryId }),
    ...(cleanLabel(label) === cleanLabel(start.label) ? {} : { label }),
    ...(hidden === start.hidden ? {} : { hidden }),
  };
}

/**
 * Every field this dialog has `sent`, as it's now, for when a reply was lost and the
 * page can't show what those saves stored. A field that was put back then has to go
 * again.
 */
export function sentAgain(sent: RowEdit, { label, hidden, type, categoryId }: RowForm): RowEdit {
  const isSorted = "type" in sent || "categoryId" in sent;
  return {
    ...("label" in sent ? { label } : {}),
    ...("hidden" in sent ? { hidden } : {}),
    ...(isSorted
      ? { type: type === "" ? null : type, categoryId: categoryId === "" ? null : categoryId }
      : {}),
  };
}

/**
 * What the row held when the screen loaded, sent with the edit, so a row that
 * hasn't changed since is saved with no read first. The stored category, even
 * one the list can't name, because the save compares it with what's stored.
 */
export function shownRow(line: TransactionLine): ShownRow {
  return { type: line.type, categoryId: line.categoryId, paired: line.paired };
}

/** Split at the amount, so a line can't break between its sign and its digits. */
export type PairWarningText = {
  before: string;
  amount: string | null;
  after: string;
};

/** Shown before saving. The write path decides the same thing again. */
export function pairWarning(
  line: TransactionLine,
  form: RowForm,
): PairWarningText | null {
  if (!line.paired || form.type === rowForm(line).type) return null;

  return line.pairedWith === null
    ? {
        before:
          "Changing the type removes this row's pair. The other row goes back to review.",
        amount: null,
        after: "",
      }
    : {
        before: `Changing the type removes this row's pair with ${line.pairedWith.account}, `,
        amount: line.pairedWith.amount,
        after: ". That row goes back to review.",
      };
}
