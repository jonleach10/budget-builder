import type { TransactionType } from "@/features/categorize/transactionType";
import { isStoredId } from "@/features/import/storedTransactions";
import { isTransactionType, RULE_TYPE_OPTIONS } from "@/features/rules/rules";
import {
  isRowTrip,
  isSameTrip,
  toRowTrip,
  toStoredTrip,
  type RowTrip,
} from "@/features/trips/rowTrip";
import type { ActionResult, WriteResult } from "@/lib/actionResult";

export const LABEL_LIMIT = 100;

/**
 * What an edit here can write, for one row or a group: the types a rule can
 * give. Only `set_reimbursement` makes a row a reimbursement, because it checks
 * the row and its links.
 */
export const EDIT_TYPE_OPTIONS = RULE_TYPE_OPTIONS;

/**
 * What the owner decided about a row. A field left out stays as it is, so a
 * label alone can't touch the row's type or category. Bank fields aren't here,
 * and `editRow` refuses any edit that names one.
 */
export type RowEdit = {
  /** Null sends the row back to review with no type. */
  type?: TransactionType | null;
  /** A category makes the row spending. Null clears the one it has. */
  categoryId?: string | null;
  /** Lives in `note`, so it never reaches `description`, rules or fingerprints. */
  label?: string;
  hidden?: boolean;
  /** Dismisses the import's possible-duplicate flag. Only import sets it. */
  possibleDuplicate?: false;
  /** The trip and its category together, so one can't be left behind. Null is no trip. */
  trip?: RowTrip | null;
};

/** What a stored row holds that decides how an edit lands on it. */
export type RowState = {
  type: TransactionType | null;
  category_id: string | null;
  transfer_pair_id: string | null;
  /** Both left out where the trip isn't part of what decides an edit. */
  trip_id?: string | null;
  trip_category_id?: string | null;
};

export type RowChanges = {
  type?: TransactionType | null;
  category_id?: string | null;
  /** `rule` is a rule from the inbox sorting rows already in review. */
  category_source?: "manual" | "rule" | null;
  note?: string | null;
  hidden?: boolean;
  possible_duplicate?: false;
  trip_id?: string | null;
  trip_category_id?: string | null;
};

/** "trip-gone" is a trip or trip category that was deleted since it was chosen. */
export type RowWrite = WriteResult | "trip-gone";

/** The part of the transactions table this needs. */
export type RowEditStore = {
  /** Null means the read failed or there's no such row. */
  read(id: string): Promise<RowState | null>;
  /** Sends every row in a pair back to review, in one update. */
  clearPair(pairId: string): Promise<WriteResult>;
  /** Lands only while the row's pair is still `pairId`, which can be null. */
  update(
    id: string,
    pairId: string | null,
    changes: RowChanges,
  ): Promise<RowWrite>;
  /**
   * Lands only while the row still holds `row`'s type, category and pair, and
   * its trip when `row` names one, so it writes what `update` would after
   * reading `row`.
   */
  updateAsShown(id: string, row: RowState, changes: RowChanges): Promise<RowWrite>;
  /**
   * Lands only on rows that still need review, have no pair and hold one of
   * the given kinds, in one write. Gives the IDs of the rows it changed.
   */
  updateInReview(
    ids: readonly string[],
    kinds: readonly ReviewKind[],
    changes: RowChanges,
  ): Promise<string[] | "failed">;
  /**
   * Puts rows a rule sorted back to `back` with no category, only where a row
   * still holds what the sort wrote: `wrote`'s type, and its category with a
   * `rule` source, or no category. Hidden and paired rows are left. Gives the
   * IDs of the rows it changed.
   */
  undoSort(
    ids: readonly string[],
    wrote: SortWrite,
    back: "spending" | null,
  ): Promise<string[] | "failed">;
};

/** A kind of row in review: Spending with no category, or no type (null). */
export type ReviewKind = "spending" | null;

/** Both kinds of row in review. */
export const EVERY_REVIEW_KIND: readonly ReviewKind[] = ["spending", null];

/** What a rule's sort wrote on each row. */
export type SortWrite = { type: TransactionType; categoryId: string | null };

/** The rows one batched write changed, by the type each had before. */
export type WrittenRows = { fromSpending: string[]; fromNoType: string[] };

/**
 * Sends `changes` to rows in review in batches, one write per kind of review
 * row, Spending first, so a row that gains a type can't be written twice. A
 * failed write stops it, and rows already written stay written. A rule's sort
 * uses it, because its undo needs to know which kind each row was.
 */
export async function writeInReview(
  store: Pick<RowEditStore, "updateInReview">,
  ids: readonly string[],
  kinds: readonly ReviewKind[],
  changes: RowChanges,
  batchSize = BATCH_SIZE,
): Promise<{ written: WrittenRows; failed: boolean }> {
  const written: WrittenRows = { fromSpending: [], fromNoType: [] };

  for (let start = 0; start < ids.length; start += batchSize) {
    const batch = ids.slice(start, start + batchSize);
    for (const type of EVERY_REVIEW_KIND) {
      if (!kinds.includes(type)) continue;
      const write = await store.updateInReview(batch, [type], changes);
      if (write === "failed") return { written, failed: true };
      (type === null ? written.fromNoType : written.fromSpending).push(...write);
    }
  }
  return { written, failed: false };
}

/**
 * Sends `changes` to both kinds of row in review in batches, one write a
 * batch. One write can't change a row twice, so no order is needed. A failed
 * batch stops it: earlier batches stay written, and that batch and later ones
 * are left as they were. Gives how many rows it changed.
 */
async function writeEachBatchOnce(
  store: Pick<RowEditStore, "updateInReview">,
  ids: readonly string[],
  changes: RowChanges,
  batchSize: number,
): Promise<{ saved: number; failed: boolean }> {
  let saved = 0;
  for (let start = 0; start < ids.length; start += batchSize) {
    const batch = ids.slice(start, start + batchSize);
    const write = await store.updateInReview(batch, EVERY_REVIEW_KIND, changes);
    if (write === "failed") return { saved, failed: true };
    saved += write.length;
  }
  return { saved, failed: false };
}

export function writtenCount({ fromSpending, fromNoType }: WrittenRows): number {
  return fromSpending.length + fromNoType.length;
}

/** How many rows one write of a group sends. */
export const BATCH_SIZE = 100;

const EDIT_FIELDS: ReadonlySet<string> = new Set([
  "type",
  "categoryId",
  "label",
  "hidden",
  "possibleDuplicate",
  "trip",
] satisfies (keyof RowEdit)[]);

const OK: ActionResult = { ok: true };
const NOT_SAVED: ActionResult = {
  ok: false,
  message: "This row wasn't saved. Try again.",
};
type Failure = Extract<ActionResult, { ok: false }>;

const BANK_DATA: Failure = {
  ok: false,
  message: "Bank dates, amounts and descriptions can't be changed.",
};
const ONLY_PAIR_REMOVED: ActionResult = {
  ok: false,
  message:
    "The pair was removed, but the rest of this edit wasn't saved. Both rows are back in review. Try again.",
};

const SPLIT_ROW: Failure = {
  ok: false,
  message:
    "This row wasn't saved, because it's split into parts and each part has its own type and category. You can see the parts on Transactions.",
};

const SPLIT_TRIP: Failure = {
  ok: false,
  message:
    "This row wasn't saved, because it's split into parts and each part has its own trip. You can see the parts on Transactions.",
};

const TRIP_CHANGED: Failure = {
  ok: false,
  message:
    "This row wasn't saved, because its trip has changed since you opened it. Open the row on Transactions to see its trip.",
};

const TRIP_GONE: Failure = {
  ok: false,
  message:
    "This row wasn't saved, because the trip or trip category you selected no longer exists. Select another, then try again.",
};

const PAIR_REMOVED_TRIP_GONE: Failure = {
  ok: false,
  message:
    "The pair was removed, but the rest of this edit wasn't saved, because the trip or trip category you selected no longer exists. Both rows are back in review. Select another, then try again.",
};

/** What `clearPair` leaves on a row. */
export const IN_REVIEW: RowState = { type: null, category_id: null, transfer_pair_id: null };

const READER_CHARACTERS = new Intl.Segmenter("en", { granularity: "grapheme" });

/** Counts what a reader sees as one character, so the cap can't cut one in half. */
export function cleanLabel(text: string): string | null {
  const characters = [...READER_CHARACTERS.segment(text.trim())];
  const capped = characters
    .slice(0, LABEL_LIMIT)
    .map(({ segment }) => segment)
    .join("")
    .trimEnd();
  return capped === "" ? null : capped;
}

function isEditType(value: unknown): value is TransactionType {
  return EDIT_TYPE_OPTIONS.some((option) => option.value === value);
}

/** A server action can be sent anything, so this checks more than the types do. */
function isValidEdit({
  type,
  categoryId,
  label,
  hidden,
  possibleDuplicate,
  trip,
}: RowEdit): boolean {
  const hasCategory = typeof categoryId === "string";
  return (
    (type === undefined || type === null || isEditType(type)) &&
    (categoryId === undefined ||
      categoryId === null ||
      (hasCategory && categoryId !== "")) &&
    (label === undefined || typeof label === "string") &&
    (hidden === undefined || typeof hidden === "boolean") &&
    (possibleDuplicate === undefined || possibleDuplicate === false) &&
    (trip === undefined || isRowTrip(trip)) &&
    (!hasCategory || type === undefined || type === "spending")
  );
}

/** Whether `editRow` would try this edit at all, before it reads the row. */
export function isAcceptedEdit(edit: RowEdit): boolean {
  return (
    typeof edit === "object" &&
    edit !== null &&
    Object.keys(edit).every((field) => EDIT_FIELDS.has(field)) &&
    isValidEdit(edit)
  );
}

export function typeAfter(row: RowState, edit: RowEdit): TransactionType | null {
  if (typeof edit.categoryId === "string") return "spending";
  return edit.type === undefined ? row.type : edit.type;
}

function namesSorting({ type, categoryId }: RowEdit): boolean {
  return type !== undefined || categoryId !== undefined;
}

/**
 * Whether the edit names a type, a category or a trip for a split row, even the one it
 * has. Its parts hold them, and a new type would leave them on a row that isn't
 * split. The database refuses that too.
 */
export function overridesParts(row: Pick<RowState, "type">, edit: RowEdit): boolean {
  return row.type === "split" && (namesSorting(edit) || edit.trip !== undefined);
}

/** The schema refuses a category on any type but spending. */
function categoryChanges(
  row: RowState,
  edit: RowEdit,
  type: TransactionType | null,
): RowChanges {
  if (typeof edit.categoryId === "string") {
    return { category_id: edit.categoryId, category_source: "manual" };
  }
  const clears = edit.categoryId === null || type !== "spending";
  return clears && row.category_id !== null
    ? { category_id: null, category_source: null }
    : {};
}

export function changesFor(row: RowState, edit: RowEdit): RowChanges {
  const type = typeAfter(row, edit);
  return {
    ...(type === row.type ? {} : { type }),
    ...categoryChanges(row, edit, type),
    ...(edit.label === undefined ? {} : { note: cleanLabel(edit.label) }),
    ...(edit.hidden === undefined ? {} : { hidden: edit.hidden }),
    ...(edit.possibleDuplicate === false ? { possible_duplicate: false } : {}),
    ...(edit.trip === undefined ? {} : toStoredTrip(edit.trip)),
  };
}

/** What the screen showed of a row when the owner chose an edit. */
export type ShownRow = {
  type: TransactionType | null;
  categoryId: string | null;
  paired: boolean;
  /** The trip it was in, or null. An edit of the trip is refused when it's in another by now. */
  tripId?: string | null;
  /** Every trip this form sent before, null for none. Any of those saves can have landed. */
  sentTrips?: readonly (RowTrip | null)[];
};

/** The trip the screen showed, as a stored row has it. Left out when the screen didn't say. */
function shownTrip(shown: ShownRow | undefined): Pick<RowState, "trip_id"> {
  if (typeof shown !== "object" || shown === null || shown.tripId === undefined) return {};
  return { trip_id: isStoredId(shown.tripId) ? shown.tripId : null };
}

/** The screen's row as a stored state, or null for a paired row or anything else. */
function unpairedState(shown: unknown): RowState | null {
  if (typeof shown !== "object" || shown === null) return null;
  const { type, categoryId, paired } = shown as Record<string, unknown>;
  const validType = type === null || type === "split" || isTransactionType(type);
  const validCategory =
    categoryId === null ||
    (typeof categoryId === "string" && categoryId !== "" && type === "spending");
  if (paired !== false || !validType || !validCategory) return null;
  return { type, category_id: categoryId, transfer_pair_id: null };
}

/**
 * Whether something else put the row in another trip than the one shown. An edit
 * names a trip with its category, so changing the category alone would move the row
 * back. A row that's exactly where this form put it, or wants it, wasn't moved: that's
 * a save whose reply was lost, or one that landed in part. Another tab can have chosen
 * the same trip, so its category has to match too.
 */
function movedTrip(row: RowState, { trip }: RowEdit, shown: ShownRow | undefined): boolean {
  const before = shownTrip(shown).trip_id;
  if (trip === undefined || before === undefined) return false;
  const now = toRowTrip(row);
  if ((now?.tripId ?? null) === before || isSameTrip(now, trip)) return false;
  // A server action can be sent anything.
  const sent: unknown = shown?.sentTrips;
  return !Array.isArray(sent) || !sent.some((one) => isRowTrip(one) && isSameTrip(now, one));
}

/** Why this edit can't be saved on this row, whatever else it changes, or null. */
function refusalFor(row: RowState, edit: RowEdit, shown: ShownRow | undefined): Failure | null {
  if (overridesParts(row, edit)) return namesSorting(edit) ? SPLIT_ROW : SPLIT_TRIP;
  return movedTrip(row, edit, shown) ? TRIP_CHANGED : null;
}

/**
 * Writes an unpaired row with no read, guarded on the type, category and pair
 * shown, and on the trip when the edit names one, so it lands only where reading
 * first would have found that state and written the same. Null when it didn't
 * land, and the row has to be read.
 */
async function editAsShown(
  store: RowEditStore,
  id: string,
  edit: RowEdit,
  shown: ShownRow | undefined,
): Promise<ActionResult | null> {
  const unpaired = unpairedState(shown);
  if (unpaired === null) return null;
  const row = edit.trip === undefined ? unpaired : { ...unpaired, ...shownTrip(shown) };
  const refusal = refusalFor(row, edit, shown);
  if (refusal !== null) return refusal;

  const changes = changesFor(row, edit);
  if (Object.keys(changes).length === 0) return null;
  const write = await store.updateAsShown(id, row, changes);
  if (write === "trip-gone") return TRIP_GONE;
  return write === "done" ? OK : null;
}

/** What a write after a read says. A pair it had to remove first stays removed. */
function savedResult(write: RowWrite, brokePair: boolean): ActionResult {
  if (write === "done") return OK;
  if (write === "trip-gone") return brokePair ? PAIR_REMOVED_TRIP_GONE : TRIP_GONE;
  return brokePair ? ONLY_PAIR_REMOVED : NOT_SAVED;
}

/**
 * The one way a stored row's review columns change. Changing a paired row's
 * type clears the pair from both rows first, in one update, so a failure can't
 * leave one row holding half a pair. The owner's choice then lands on a row
 * that's back in review. A split row takes a label or hiding, and no type,
 * category or trip, because its parts have those. A trip is refused when the row
 * is in another one by now than `shown` says.
 *
 * With `shown`, the row is first written with no read. If it changed since the
 * screen loaded, that write finds nothing and the edit goes on as without it.
 */
export async function editRow(
  store: RowEditStore,
  id: string,
  edit: RowEdit,
  shown?: ShownRow,
): Promise<ActionResult> {
  if (typeof edit !== "object" || edit === null) return NOT_SAVED;
  if (Object.keys(edit).some((field) => !EDIT_FIELDS.has(field))) {
    return BANK_DATA;
  }
  if (!isValidEdit(edit)) return NOT_SAVED;

  const quick = await editAsShown(store, id, edit, shown);
  if (quick !== null) return quick;

  const row = await store.read(id);
  if (row === null) return NOT_SAVED;
  const refusal = refusalFor(row, edit, shown);
  if (refusal !== null) return refusal;

  const pairId = row.transfer_pair_id;
  const breaksPair = pairId !== null && typeAfter(row, edit) !== row.type;
  if (breaksPair && (await store.clearPair(pairId)) !== "done") {
    return NOT_SAVED;
  }

  const start = breaksPair ? IN_REVIEW : row;
  const changes = changesFor(start, edit);
  if (Object.keys(changes).length === 0) return OK;

  return savedResult(await store.update(id, start.transfer_pair_id, changes), breaksPair);
}

export function count(rows: number): string {
  return rows.toLocaleString("en-US");
}

export function rowsWere(rows: number): string {
  return rows === 1 ? "1 row was" : `${count(rows)} rows were`;
}

export function noneSaved(total: number): Failure {
  return {
    ok: false,
    message:
      total === 1
        ? "This row wasn't saved. Try again."
        : "These rows weren't saved. Try again.",
  };
}

export const ROWS_CHANGED: Failure = {
  ok: false,
  message:
    "These rows have changed, so none were saved. Check the rows, then try again.",
};

function isIdList(ids: unknown): ids is string[] {
  return (
    Array.isArray(ids) &&
    ids.length > 0 &&
    ids.every((id) => typeof id === "string" && id !== "")
  );
}

/**
 * Gives one decision to many rows in review, such as a merchant group, using
 * `editRow`'s change logic on a row in review. It saves in batches, one write
 * a batch for both kinds of review row. A failed batch stops it: rows already
 * saved stay saved, and the rest stay in review, so trying again is safe. A
 * row that left review since the inbox loaded, or holds a pair, is left as it
 * is.
 */
export type RowsResult =
  | { ok: true; notice: string; saved: number; total: number }
  | { ok: false; message: string };

/**
 * What a batched edit did: how many rows it saved of the ones sent, and whether
 * a batch failed. `refused` means the edit was refused before anything saved.
 */
export type RowsWritten =
  | { refused: Failure }
  | { saved: number; total: number; failed: boolean };

/**
 * `editRows` without its wording, for a screen that says what it saved in its
 * own words. It checks the edit and saves it in the same way.
 */
export async function writeRows(
  store: RowEditStore,
  ids: readonly string[],
  edit: RowEdit,
  batchSize = BATCH_SIZE,
): Promise<RowsWritten> {
  if (!isIdList(ids) || typeof edit !== "object" || edit === null) {
    return { refused: noneSaved(2) };
  }
  if (Object.keys(edit).some((field) => !EDIT_FIELDS.has(field))) {
    return { refused: BANK_DATA };
  }
  if (!isValidEdit(edit)) return { refused: noneSaved(2) };

  const unique = [...new Set(ids)];
  const { saved, failed } = await writeEachBatchOnce(
    store,
    unique,
    changesFor(IN_REVIEW, edit),
    batchSize,
  );
  return { saved, total: unique.length, failed };
}

export async function editRows(
  store: RowEditStore,
  ids: readonly string[],
  edit: RowEdit,
  batchSize = BATCH_SIZE,
): Promise<RowsResult> {
  const write = await writeRows(store, ids, edit, batchSize);
  if ("refused" in write) return write.refused;
  const { saved, total, failed } = write;

  if (failed) {
    if (saved === 0) return noneSaved(total);
    return {
      ok: false,
      message: `${count(saved)} of ${count(total)} rows were saved. The rest are still in the inbox. Accept the group again to finish.`,
    };
  }
  if (saved === 0) return ROWS_CHANGED;
  return { ok: true, notice: `${rowsWere(saved)} saved.`, saved, total };
}
