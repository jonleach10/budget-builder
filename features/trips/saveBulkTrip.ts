import { isStoredId } from "@/features/import/storedTransactions";
import { BATCH_SIZE } from "@/features/transactions/rowEdits";
import { isThere, ROW_LIMIT, type AddRowsResult, type LeftRows, type RowInTrip } from "./bulkTrip";
import type { BulkTripStore, RowNow } from "./bulkTripStore";
import { leftTexts } from "./bulkTripTexts";
import { isRowTrip, toRowTrip, type RowTrip } from "./rowTrip";

type Failure = Extract<AddRowsResult, { ok: false }>;

const refused = (message: string): Failure => ({ ok: false, message });

const NOT_ADDED = "These rows weren't added. Try again.";
const TOO_MANY = `Select at most ${ROW_LIMIT} rows at a time.`;
const START_AGAIN = "Close this, then open it again.";
const GONE = "because the trip or trip category you selected no longer exists.";

/** A server action can be sent anything, so this checks more than the types do. */
function isRowInTrip(row: unknown): row is RowInTrip {
  if (typeof row !== "object" || row === null) return false;
  const { id, trip } = row as Record<string, unknown>;
  return isStoredId(id) && isRowTrip(trip);
}

function refusalFor(rows: unknown, trip: unknown): Failure | null {
  if (!Array.isArray(rows) || rows.length === 0) return refused(NOT_ADDED);
  if (rows.length > ROW_LIMIT) return refused(TOO_MANY);
  return rows.every(isRowInTrip) && trip !== null && isRowTrip(trip) ? null : refused(NOT_ADDED);
}

type Batch = { from: string | null; ids: string[] };

/** One write checks one trip to move rows from, so each trip's rows go by themselves. */
function batchesOf(rows: readonly RowInTrip[], size: number): Batch[] {
  const byTrip = new Map<string | null, string[]>();
  for (const { id, trip } of rows) {
    const from = trip?.tripId ?? null;
    const ids = byTrip.get(from);
    if (ids === undefined) byTrip.set(from, [id]);
    else ids.push(id);
  }
  return [...byTrip].flatMap(([from, ids]) =>
    Array.from({ length: Math.ceil(ids.length / size) }, (_, index) => ({
      from,
      ids: ids.slice(index * size, (index + 1) * size),
    })),
  );
}

type Written = { added: ReadonlySet<string>; stopped: "trip-gone" | "failed" | null };

/** A write that fails stops it, and rows already added stay added. */
async function writeBatches(
  store: BulkTripStore,
  batches: readonly Batch[],
  trip: RowTrip,
): Promise<Written> {
  const added = new Set<string>();
  for (const { from, ids } of batches) {
    const write = await store.add(ids, from, trip);
    if (typeof write === "string") return { added, stopped: write };
    for (const id of write) added.add(id);
  }
  return { added, stopped: null };
}

/** Rows that were added are found in the trip when the same save is sent again. */
function stoppedText(stopped: "trip-gone" | "failed", added: number, total: number): string {
  if (stopped === "trip-gone") {
    return added === 0
      ? `These rows weren't added, ${GONE} ${START_AGAIN}`
      : `Some rows weren't added, ${GONE} ${START_AGAIN}`;
  }
  return added === 0 ? NOT_ADDED : `${added} of ${total} rows were added. Try again to add the rest.`;
}

function whereIs(row: RowNow | undefined, trip: RowTrip): keyof LeftRows | "already" {
  if (row === undefined) return "missing";
  if (row.type === "split") return "split";
  return isThere(toRowTrip(row), trip) ? "already" : "moved";
}

/**
 * Puts the rows in the trip, each under the same category. A row changes only while
 * it's still in the trip it was shown in and isn't split. The ones that weren't
 * changed are then read, to say which are in the trip already, as they all are when a
 * save is sent again after its reply was lost, and why the others were left.
 */
export async function addRowsToTrip(
  store: BulkTripStore,
  rows: readonly RowInTrip[],
  trip: RowTrip,
  batchSize = BATCH_SIZE,
): Promise<AddRowsResult> {
  const refusal = refusalFor(rows, trip);
  if (refusal !== null) return refusal;

  const shown = [...new Map(rows.map((row) => [row.id, row])).values()];
  const toMove = shown.filter((row) => !isThere(row.trip, trip));
  const { added, stopped } = await writeBatches(store, batchesOf(toMove, batchSize), trip);
  if (stopped !== null) return refused(stoppedText(stopped, added.size, toMove.length));

  const left = { already: 0, moved: 0, split: 0, missing: 0 };
  const leftIds = shown.flatMap(({ id }) => (added.has(id) ? [] : [id]));
  if (leftIds.length > 0) {
    const now = await store.read(leftIds);
    if (now === null) {
      return refused(
        `${added.size} of ${shown.length} rows were added. The others can't be checked, and may be in the trip already. Try again.`,
      );
    }
    const byId = new Map(now.map((row) => [row.id, row]));
    for (const id of leftIds) left[whereIs(byId.get(id), trip)] += 1;
  }

  return added.size + left.already === 0
    ? refused([...leftTexts(left), START_AGAIN].join(" "))
    : { ok: true, added: added.size, ...left };
}
