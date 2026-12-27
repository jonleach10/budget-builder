import { isStoredId } from "@/features/import/storedTransactions";
import { cleanLabel } from "@/features/transactions/rowEdits";
import {
  isRowTrip,
  isSameTrip,
  toRowTrip,
  toStoredTrip,
  type RowTrip,
} from "@/features/trips/rowTrip";
import type { ActionResult } from "@/lib/actionResult";
import { inPositionOrder } from "@/lib/ordering";
import { checkSplit } from "./checkSplit";
import type { PartToSave } from "./splitForm";
import type { PartToStore, SplitRefusal, SplitRow, SplitStore, Trip } from "./splitStore";
import { tripForNewPart } from "./storedTrips";

/**
 * Which split the form opened with: its parts' IDs in order, or null for a row
 * that wasn't split. Every save gives the parts new IDs, so this names one version.
 */
export type ShownSplit = readonly string[] | null;

export type SplitSave = {
  parts: readonly PartToSave[];
  shown: ShownSplit;
  /**
   * The trip the row itself was in when a first split's form read it, null for none.
   * Left out for a row that's split, and until the trips are read.
   */
  rowTrip?: RowTrip | null;
};

type Failure = Extract<ActionResult, { ok: false }>;

const failure = (message: string): Failure => ({ ok: false, message });

const NOT_SAVED = failure("The split wasn't saved. Try again.");
const NOT_REMOVED = failure("The split wasn't removed. Try again.");
const ROW_GONE = failure("This row no longer exists. Reload the page to see the current rows.");
const CHANGED = failure(
  "Nothing was saved, because this row's split has changed since you opened it. Open the row on Transactions to see it.",
);
const ROW_TRIP_CHANGED = failure(
  "Nothing was saved, because this row's trip has changed since you opened it. Close the form, then open it again to see its trip.",
);

const REFUSED: Record<Exclude<SplitRefusal, "row-gone">, Failure> = {
  "row-unfit": failure(
    "Nothing was saved, because this row is hidden, part of a transfer, or no longer Spending or Personal. Reload the page to check the row.",
  ),
  "not-split": CHANGED,
  "paid-back": failure(
    "Nothing was saved, because a reimbursement is linked to this payment. Choose another payment for that reimbursement, then try again.",
  ),
  "doesnt-add-up": failure(
    "The split wasn't saved, because its parts don't add up to the row. Change an amount, then try again.",
  ),
  "trips-changed": CHANGED,
  "category-gone": failure(
    "The split wasn't saved, because a category you selected no longer exists. Reload the page, then try again.",
  ),
  "trip-gone": failure(
    "The split wasn't saved, because the trip or trip category of a part no longer exists. Reload the page, then try again.",
  ),
};

/** More than any bill has, so a request can't store a list without end. */
const MOST_PARTS = 200;

const isIdOrNull = (value: unknown) => value === null || isStoredId(value);

function isAcceptedPart(part: PartToSave): boolean {
  if (typeof part !== "object" || part === null) return false;
  const { storedId, amountMinor, type, categoryId, name, trip } = part;
  return (
    isIdOrNull(storedId) &&
    (trip === undefined || isRowTrip(trip)) &&
    Number.isSafeInteger(amountMinor) &&
    typeof name === "string" &&
    (type === "spending" ? isStoredId(categoryId) : type === "personal" && categoryId === null)
  );
}

function isAcceptedShown(shown: unknown): shown is ShownSplit {
  return shown === null || (Array.isArray(shown) && shown.every(isStoredId));
}

/** A server action can be sent anything, so this checks more than the types do. */
function isAcceptedSave(id: string, save: SplitSave): boolean {
  if (!isStoredId(id) || typeof save !== "object" || save === null) return false;
  const { parts, shown, rowTrip } = save;
  if (!isAcceptedShown(shown) || !Array.isArray(parts)) return false;
  if (rowTrip !== undefined && !isRowTrip(rowTrip)) return false;
  if (parts.length > MOST_PARTS || !parts.every(isAcceptedPart)) return false;

  // Two parts can't both be the stored one, or its trip would count twice.
  const kept = parts.flatMap(({ storedId }: PartToSave) => storedId ?? []);
  return new Set(kept).size === kept.length;
}

function shownNow({ type, parts }: SplitRow): ShownSplit {
  return type === "split" ? inPositionOrder(parts).map(({ id }) => id) : null;
}

function isSameSplit(a: ShownSplit, b: ShownSplit): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

type PartContent = Omit<PartToStore, keyof Trip>;

function contentOf({ amountMinor, type, categoryId, name }: PartToSave): PartContent {
  return {
    amount_minor: amountMinor,
    type,
    category_id: categoryId,
    note: cleanLabel(name),
  };
}

/** Whether a stored part is what this one asks for. One sent without a trip asks for none in particular. */
function isStoredAs(wanted: PartToSave, part: SplitRow["parts"][number]): boolean {
  const { amount_minor, type, category_id, note } = contentOf(wanted);
  return (
    part.amount_minor === amount_minor &&
    part.type === type &&
    part.category_id === category_id &&
    (part.note ?? null) === note &&
    (wanted.trip === undefined || isSameTrip(wanted.trip, toRowTrip(part)))
  );
}

/** Whether the row already holds these parts, as it does when a save's reply was lost. */
function holds({ type, parts }: SplitRow, wanted: readonly PartToSave[]): boolean {
  const stored = inPositionOrder(parts);
  return (
    type === "split" &&
    stored.length === wanted.length &&
    wanted.every((part, index) => isStoredAs(part, stored[index]))
  );
}

/**
 * Every part with both its trip fields: the trip the form showed. A save made before
 * the form knew the trips names none, and then a stored part keeps its own, whatever
 * else changed about it, and a new one gets `tripForNewPart`.
 */
function withTrips(row: SplitRow, parts: readonly PartToSave[]): PartToStore[] {
  const stored = new Map<string, Trip>(
    row.type === "split" ? row.parts.map((part) => [part.id, part]) : [],
  );
  const fallback = toStoredTrip(tripForNewPart(row));
  return parts.map((part) => {
    const own = part.storedId === null ? undefined : stored.get(part.storedId);
    const { trip_id, trip_category_id } =
      part.trip === undefined ? (own ?? fallback) : toStoredTrip(part.trip);
    return { ...contentOf(part), trip_id, trip_category_id };
  });
}

function resultOf(
  outcome: Awaited<ReturnType<SplitStore["set"]>>,
  failed: Failure,
): ActionResult {
  if (outcome === "done") return { ok: true };
  if (outcome === "failed") return failed;
  return outcome === "row-gone" ? ROW_GONE : REFUSED[outcome];
}

/**
 * Splits a row into these parts, or replaces the ones it has. The row is read
 * first, for its trips and to see whether another tab changed the split. Sending
 * the same save again after a lost reply changes nothing and says it's done.
 */
export async function saveSplit(
  store: SplitStore,
  id: string,
  save: SplitSave,
): Promise<ActionResult> {
  if (!isAcceptedSave(id, save)) return NOT_SAVED;
  const row = await store.read(id);
  if (row === "failed") return NOT_SAVED;
  if (row === "missing") return ROW_GONE;

  if (holds(row, save.parts)) return { ok: true };
  if (!isSameSplit(shownNow(row), save.shown)) return CHANGED;
  // The parts name the trip the form showed, which would undo another tab's choice.
  if (save.rowTrip !== undefined && !isSameTrip(save.rowTrip, toRowTrip(row))) {
    return ROW_TRIP_CHANGED;
  }

  const { currency } = row;
  const { problem } = checkSplit(
    { minor: row.amount_minor, currency },
    save.parts.map(({ amountMinor }) => ({ minor: amountMinor, currency })),
  );
  if (problem !== null) return REFUSED["doesnt-add-up"];

  return resultOf(await store.set(id, withTrips(row, save.parts)), NOT_SAVED);
}

/** Takes a split away. The row is Spending with no category again, so it goes back to Review. */
export async function removeSplit(
  store: SplitStore,
  id: string,
  shown: ShownSplit,
): Promise<ActionResult> {
  if (!isStoredId(id) || !isAcceptedShown(shown)) return NOT_REMOVED;
  const row = await store.read(id);
  if (row === "failed") return NOT_REMOVED;
  if (row === "missing") return ROW_GONE;

  // A lost reply, or another tab. Either way it's gone.
  if (row.type !== "split") return { ok: true };
  if (!isSameSplit(shownNow(row), shown)) return CHANGED;
  return resultOf(await store.set(id, []), NOT_REMOVED);
}
