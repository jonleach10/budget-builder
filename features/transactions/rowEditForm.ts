import type { TransactionType } from "@/features/categorize/transactionType";
import type { HandedBack } from "@/features/reimbursements/choosePayments";
import { droppedLinksText } from "@/features/reimbursements/linkTexts";
import type { ReimbursementSave } from "@/features/reimbursements/saveReimbursement";
import { TYPE_OPTIONS } from "@/features/rules/rules";
import { isSameTrip, type RowTrip } from "@/features/trips/rowTrip";
import {
  cleanLabel,
  EDIT_TYPE_OPTIONS,
  type RowEdit,
  type ShownRow,
} from "./rowEdits";
import type { RowLinks } from "./rowLinks";
import type { TransactionLine } from "./transactionsScreenData";

/** Edit Row's fields. A blank type or category means the row has none. */
export type RowForm = {
  label: string;
  type: TransactionType | "";
  categoryId: string;
  hidden: boolean;
  /** What Choose Payment handed back, not stored yet. Left out, the payments are as stored. */
  payments?: HandedBack;
  /** The trip the owner chose, null for none. Left out, it's as stored. */
  trip?: RowTrip | null;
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
 * What an edit can write, Reimbursement for money in, and the row's own type when
 * that's another one, so the form shows it as it is. Leaving it chosen sends no
 * type.
 */
export function typeChoices(line: TransactionLine, form: RowForm) {
  const also: readonly RowForm["type"][] = [
    line.type ?? "",
    form.type,
    ...(line.moneyIn ? (["reimbursement"] as const) : []),
  ];
  return TYPE_OPTIONS.filter(
    (option) => EDIT_TYPE_OPTIONS.includes(option) || also.includes(option.value),
  );
}

/** Takes the place of a split row's type, category and trip, which only its parts have. */
export function splitNote({ split }: TransactionLine): string {
  const parts = split === undefined ? "parts" : `${split.parts.length} parts`;
  return `This row is split into ${parts}. Each part has its own type, category and trip, so the row has none to change.`;
}

/**
 * A category only means something under Spending, so changing type clears it.
 * Payments only mean something under Reimbursement, which starts with the ones a
 * row was linked to before, if it's changed back.
 */
export function withFormType(
  form: RowForm,
  type: RowForm["type"],
  line?: TransactionLine,
): RowForm {
  const kept = line?.type === "reimbursement" ? undefined : line?.keptPayments;
  const payments = type === "reimbursement" ? kept : undefined;
  return { ...form, type, categoryId: "", payments };
}

/**
 * The fields as they can be saved on this row. One that was split since the dialog
 * opened has no type, category, payments or trip to choose, so a choice made before
 * that is dropped, and the label and hiding can still be saved.
 */
export function fieldsFor(line: TransactionLine, form: RowForm): RowForm {
  return line.type === "split"
    ? { ...form, type: "split", categoryId: "", payments: undefined, trip: undefined }
    : form;
}

/**
 * What to compare the fields with when saving: `opened`, what they showed when
 * the dialog opened. A late reply can change `line` since, and a field the owner
 * left alone must not undo that. A field this dialog has already `sent` may be
 * stored by now, so it's compared with the row, and can be put back. The row's trip
 * isn't on `line`, so a trip sent before is compared with nothing, and sent again.
 */
export function comparedWith(
  opened: RowForm,
  line: TransactionLine,
  sent: RowEdit,
): RowForm {
  const now = rowForm(line);
  return fieldsFor(line, {
    label: "label" in sent ? now.label : opened.label,
    type: "type" in sent ? now.type : opened.type,
    categoryId: "categoryId" in sent ? now.categoryId : opened.categoryId,
    hidden: "hidden" in sent ? now.hidden : opened.hidden,
    trip: "trip" in sent ? undefined : opened.trip,
  });
}

/** Nothing until the owner chooses one, so a trip that isn't read yet can't be cleared. */
function tripEdit(start: RowForm, { trip }: RowForm): Pick<RowEdit, "trip"> {
  if (trip === undefined) return {};
  const isStored = start.trip !== undefined && isSameTrip(trip, start.trip);
  return isStored ? {} : { trip };
}

/** `reimbursementFrom` saves this type, and the function it goes through clears the category. */
function plainEdit(start: RowForm, { type, categoryId }: RowForm): RowEdit {
  if (type === "reimbursement") return {};
  return {
    ...(type === start.type ? {} : { type: type === "" ? null : type }),
    ...(categoryId === start.categoryId
      ? {}
      : { categoryId: categoryId === "" ? null : categoryId }),
  };
}

/**
 * Only what the owner changed, because the write path treats every field it's
 * given as a decision. Saving a label on a row a rule categorized leaves the
 * category out, so the row doesn't start counting as confirmed.
 */
export function editFrom(start: RowForm, form: RowForm): RowEdit {
  const { label, hidden } = form;

  return {
    ...plainEdit(start, form),
    ...(cleanLabel(label) === cleanLabel(start.label) ? {} : { label }),
    ...(hidden === start.hidden ? {} : { hidden }),
    ...tripEdit(start, form),
  };
}

/**
 * Every field this dialog has `sent`, as it's now, for when the page can't show what
 * those saves stored: the row has left it, or a reply was lost. A field that was put
 * back then has to go again. The trip isn't here, because `editFrom` sends it again
 * anyway.
 */
export function sentAgain(sent: RowEdit, { label, hidden, type, categoryId }: RowForm): RowEdit {
  const isSorted = "type" in sent || "categoryId" in sent;
  // A plain edit can't write either of these.
  const isPlain = type !== "reimbursement" && type !== "split";
  return {
    ...("label" in sent ? { label } : {}),
    ...("hidden" in sent ? { hidden } : {}),
    ...(isSorted && isPlain
      ? { type: type === "" ? null : type, categoryId: categoryId === "" ? null : categoryId }
      : {}),
  };
}

/**
 * What to save the row with as a reimbursement, or null when it isn't one or
 * nothing about that changed. Its links are null when the form holds no payments,
 * which isn't the same as payments the owner cleared.
 */
export function reimbursementFrom(
  start: RowForm,
  form: RowForm,
): Required<Pick<ReimbursementSave, "links" | "edit">> | null {
  if (form.type !== "reimbursement") return null;
  if (form.payments === undefined && start.type === "reimbursement") return null;
  return {
    links: form.payments?.links ?? null,
    edit: { ...editFrom(start, form), ...(form.hidden ? { hidden: true } : {}) },
  };
}

/**
 * Whether the form is back at a stored reimbursement after it sent another type, when
 * the page can't show what that save stored. Making the row one again would replace its
 * payments, and the form doesn't have them, so only a reload can tell.
 */
export function needsReload(start: RowForm, form: RowForm, sent: RowEdit): boolean {
  return (
    form.type === "reimbursement" &&
    form.payments === undefined &&
    start.type === "reimbursement" &&
    sent.type !== undefined &&
    sent.type !== "reimbursement"
  );
}

/** Whether the owner changed anything since the dialog opened. */
export function isUnsaved(line: TransactionLine, opened: RowForm, form: RowForm): boolean {
  const start = comparedWith(opened, line, {});
  return reimbursementFrom(start, form) !== null || Object.keys(editFrom(start, form)).length > 0;
}

/**
 * Says which links the save removes because their payment can't take the money any
 * more. Null when it removes none, or leaves the links alone.
 */
export function droppedLinks(line: TransactionLine, form: RowForm): string | null {
  const replacesLinks = form.payments !== undefined || line.type !== "reimbursement";
  if (form.type !== "reimbursement" || !replacesLinks) return null;
  return droppedLinksText(line.unfitPayments ?? 0);
}

/**
 * What the row held when the screen loaded, sent with the edit, so a row that
 * hasn't changed since is saved with no read first. The stored category, even
 * one the list can't name, because the save compares it with what's stored. The
 * trip is the one the form read as it opened, and left out until it has. `sentTrips`
 * are the ones it sent before, any of which can be stored by now.
 */
export function shownRow(
  line: TransactionLine,
  trip?: RowTrip | null,
  sentTrips: readonly (RowTrip | null)[] = [],
): ShownRow {
  return {
    type: line.type,
    categoryId: line.categoryId,
    paired: line.paired,
    ...(trip === undefined ? {} : { tripId: trip?.tripId ?? null }),
    ...(sentTrips.length === 0 ? {} : { sentTrips }),
  };
}

/**
 * The linked rows the form shows. A reimbursement always has a list, because the
 * button to choose its payments goes under it, also when none is chosen. Given
 * another type, it has none, and the warning says what that does to its link.
 */
export function linksShown(line: TransactionLine, form: RowForm): RowLinks | null {
  const { links } = line;
  if (form.type !== "reimbursement") return links?.kind === "payment" ? links : null;
  if (form.payments === undefined && links?.kind === "reimbursement") return links;

  // A hidden reimbursement's links count for nothing, so only the kept ones name them.
  const stored = line.type === "reimbursement" ? line.keptPayments : undefined;
  const shown = form.payments ?? stored;
  return {
    kind: "reimbursement",
    paysBack: shown?.lines ?? [],
    leftOver: shown?.leftOver ?? null,
    notes: [],
  };
}

/** Split at the amount, so a line can't break between its sign and its digits. */
export type RowWarning = {
  before: string;
  amount: string | null;
  after: string;
};

function pairWarning(line: TransactionLine, form: RowForm): RowWarning | null {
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

/** The link is kept and ignored, so changing the row back restores it. */
function linkWarning({ type, links }: TransactionLine, form: RowForm): RowWarning | null {
  if (links === null) return null;
  const isPayment = links.kind === "payment";
  if (!isPayment && links.paysBack.length === 0) return null;

  const change =
    form.type !== type ? "change the type" : form.hidden ? "hide this row" : null;
  if (change === null) return null;
  return {
    before: isPayment
      ? `This payment has a reimbursement linked. If you ${change}, the reimbursement stops counting against it.`
      : `This reimbursement is linked to a payment. If you ${change}, it stops counting against that payment.`,
    amount: null,
    after: "",
  };
}

/** Shown before saving. The write path decides the same thing again. */
export function rowWarning(line: TransactionLine, form: RowForm): RowWarning | null {
  return pairWarning(line, form) ?? linkWarning(line, form);
}
