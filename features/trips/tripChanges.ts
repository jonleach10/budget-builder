import { createHash } from "node:crypto";
import { checkAmount } from "@/features/budget/amountInput";
import { currencyFor } from "@/features/budget/budget";
import { isStoredId } from "@/features/import/storedTransactions";
import { checkName, duplicateName, nameKey } from "@/features/settings/names";
import type { ActionResult, WriteResult } from "@/lib/actionResult";
import { inPositionOrder, nextPosition } from "@/lib/ordering";
import type { TripRecord } from "./tripsList";
import type { TripStore } from "./tripStore";

type Failure = Extract<ActionResult, { ok: false }>;

const TRIP = "trip";
const CATEGORY = "trip category";

const OK: ActionResult = { ok: true };
const DELETED: ActionResult = { ok: true, notice: "Trip category deleted." };
const failure = (message: string): Failure => ({ ok: false, message });

const TRIP_NOT_SAVED = failure("The trip wasn't saved. Try again.");
const TRIP_NOT_DELETED = failure("The trip wasn't deleted. Try again.");
const TRIP_GONE = failure("This trip no longer exists. Open Trips to see the current list.");
const TRIP_CHANGED = failure(
  "Nothing was deleted, because the number of transactions in this trip has changed. Check the new number, then try again.",
);
const CATEGORY_NOT_SAVED = failure("The trip category wasn't saved. Try again.");
const CATEGORY_NOT_DELETED = failure("The trip category wasn't deleted. Try again.");
const CATEGORY_GONE = failure(
  "This trip category no longer exists. Reload the page to see the current list.",
);
const CATEGORY_CHANGED = failure(
  "Nothing was deleted, because the number of transactions in this trip category has changed. Check the new number, then try again.",
);
const CATEGORY_PLAN_CHANGED = failure(
  "Nothing was deleted, because this trip category's planned amount has changed. Check the new amount, then try again.",
);
const ORDER_NOT_SAVED = failure("The new order wasn't saved. Try again.");
const ORDER_PARTLY_SAVED = failure("Only part of the new order was saved. Try again.");
const BAD_AMOUNTS = failure(
  "The planned amounts weren't saved. Correct the highlighted amounts and try again.",
);
const PLANS_NOT_SAVED = failure("The planned amounts weren't saved. Try again.");
const PLANS_PARTLY_SAVED = failure("Some planned amounts weren't saved. Try again.");
const PLAN_GONE =
  "A trip category was deleted since this page loaded, so its planned amount wasn't saved.";

function outcome(
  write: WriteResult | "duplicate",
  noun: string,
  { failed, missing }: { failed: Failure; missing: Failure },
): ActionResult {
  switch (write) {
    case "done":
      return OK;
    case "duplicate":
      return failure(duplicateName(noun));
    case "missing":
      return missing;
    case "failed":
      return failed;
  }
}

/** A server action can be sent anything, so a name is checked before it's trimmed. */
const isText = (value: unknown): value is string => typeof value === "string";

export type CreateTripResult = { ok: true; tripId: string } | Failure;

/** An ID worked out from a text, the same each time, so a try that's sent again finds its trip. */
function idFrom(text: string): string {
  const hex = createHash("sha256").update(text).digest("hex");
  return [hex.slice(0, 8), hex.slice(8, 12), `4${hex.slice(12, 15)}`, `8${hex.slice(15, 18)}`, hex.slice(18, 30)].join("-");
}

/**
 * The new trip's ID comes from its name and a key the tab keeps, the same one when it
 * sends the name again after a lost reply or a reload. So a trip with that ID is the one
 * the tab made, and not another with its name. Two cases take the next ID in line: the
 * trip with the first one has been renamed, or it's another user's, who used the tab before.
 */
export async function createTrip(
  store: TripStore,
  tabKey: string,
  name: string,
): Promise<CreateTripResult> {
  if (!isStoredId(tabKey) || !isText(name)) return TRIP_NOT_SAVED;
  const first = idFrom(`${tabKey} ${nameKey(name)}`);
  const ids = [first, idFrom(first), idFrom(idFrom(first))];
  const hasTheName = (trip: TripRecord) => nameKey(trip.name) === nameKey(name);
  const madeAmong = (trips: readonly TripRecord[]) =>
    trips.find((trip) => ids.includes(trip.id) && hasTheName(trip));

  const trips = await store.trips();
  if (trips === null) return TRIP_NOT_SAVED;
  const made = madeAmong(trips);
  if (made !== undefined) return { ok: true, tripId: made.id };

  const check = checkName(name, trips, { noun: TRIP });
  if (!check.ok) return check;

  for (const tripId of ids.filter((id) => !trips.some((trip) => trip.id === id))) {
    const added = await store.addTrip(tripId, check.name);
    if (added === "done") return { ok: true, tripId };
    if (added === "failed") return TRIP_NOT_SAVED;
    // The first try can have been stored since the names were read.
    const now = await store.trips();
    const late = madeAmong(now ?? []);
    if (late !== undefined) return { ok: true, tripId: late.id };
    // No trip of this user's has the name, so what's taken is the ID.
    if (now === null || now.some(hasTheName)) break;
  }
  return failure(duplicateName(TRIP));
}

export async function renameTrip(
  store: TripStore,
  id: string,
  name: string,
): Promise<ActionResult> {
  if (!isStoredId(id) || !isText(name)) return TRIP_NOT_SAVED;
  const trips = await store.trips();
  if (trips === null) return TRIP_NOT_SAVED;
  if (!trips.some((trip) => trip.id === id)) return TRIP_GONE;

  const check = checkName(name, trips, { noun: TRIP, ownId: id });
  if (!check.ok) return check;
  return outcome(await store.renameTrip(id, check.name), TRIP, {
    failed: TRIP_NOT_SAVED,
    missing: TRIP_GONE,
  });
}

/**
 * Deletes a trip, whose rows stay and leave it. `shownTransactions` is how many the
 * question said would leave, and with another number stored now, nothing is deleted.
 * A trip that's gone already is done, as it is when a reply was lost.
 */
export async function deleteTrip(
  store: TripStore,
  id: string,
  shownTransactions: number,
): Promise<ActionResult> {
  if (!isStoredId(id)) return TRIP_NOT_DELETED;
  const [trips, transactions] = await Promise.all([
    store.trips(),
    store.transactionsIn({ tripId: id }),
  ]);
  if (trips === null || transactions === null) return TRIP_NOT_DELETED;
  if (!trips.some((trip) => trip.id === id)) return OK;
  if (transactions !== shownTransactions) return TRIP_CHANGED;

  return (await store.removeTrip(id)) === "failed" ? TRIP_NOT_DELETED : OK;
}

export type NewTripCategory = {
  name: string;
  /** As typed. Blank is no plan, which isn't a plan of zero. */
  planned: string;
};

/** With the field that's wrong, when one is. */
export type AddTripCategoryResult = ActionResult | (Failure & { field: keyof NewTripCategory });

/** Adds one at the end of the trip's list. */
export async function addTripCategory(
  store: TripStore,
  tripId: string,
  { name, planned }: NewTripCategory,
): Promise<AddTripCategoryResult> {
  if (!isStoredId(tripId) || !isText(name) || !isText(planned)) return CATEGORY_NOT_SAVED;
  const categories = await store.categories(tripId);
  if (categories === null) return CATEGORY_NOT_SAVED;

  const check = checkName(name, categories, { noun: CATEGORY });
  if (!check.ok) return { ...check, field: "name" };
  const amount = checkAmount(planned, currencyFor("US"));
  if (!amount.ok) return { ...failure(amount.message), field: "planned" };

  const added = await store.addCategory({
    tripId,
    name: check.name,
    position: nextPosition(categories),
    plannedMinor: amount.minor,
  });
  if (added === "duplicate") return { ...failure(duplicateName(CATEGORY)), field: "name" };
  return outcome(added, CATEGORY, { failed: CATEGORY_NOT_SAVED, missing: TRIP_GONE });
}

export async function renameTripCategory(
  store: TripStore,
  tripId: string,
  { id, name }: { id: string; name: string },
): Promise<ActionResult> {
  if (![tripId, id].every(isStoredId) || !isText(name)) return CATEGORY_NOT_SAVED;
  const categories = await store.categories(tripId);
  if (categories === null) return CATEGORY_NOT_SAVED;
  if (!categories.some((category) => category.id === id)) return CATEGORY_GONE;

  const check = checkName(name, categories, { noun: CATEGORY, ownId: id });
  if (!check.ok) return check;
  return outcome(await store.updateCategory(id, { name: check.name }), CATEGORY, {
    failed: CATEGORY_NOT_SAVED,
    missing: CATEGORY_GONE,
  });
}

/**
 * Puts a trip's categories in the order the screen wants to show, so sending it again
 * after a lost reply moves nothing twice. One the screen didn't have goes last.
 */
export async function orderTripCategories(
  store: TripStore,
  tripId: string,
  ids: readonly string[],
): Promise<ActionResult> {
  if (!isStoredId(tripId) || !Array.isArray(ids)) return ORDER_NOT_SAVED;
  const categories = await store.categories(tripId);
  if (categories === null) return ORDER_NOT_SAVED;

  const placeOf = ({ id }: { id: string }) =>
    ids.includes(id) ? ids.indexOf(id) : ids.length;
  const moves = inPositionOrder(categories)
    .sort((a, b) => placeOf(a) - placeOf(b))
    .flatMap(({ id, position }, index) => (position === index ? [] : [{ id, position: index }]));
  // Each write sets a whole position, so none depends on another.
  const writes = await Promise.all(
    moves.map(({ id, position }) => store.updateCategory(id, { position })),
  );
  if (!writes.includes("failed")) return OK;
  return writes.includes("done") ? ORDER_PARTLY_SAVED : ORDER_NOT_SAVED;
}

/** A trip category as the screen showed it, with what a delete takes from it. */
export type ShownTripCategory = {
  id: string;
  shownTransactions: number;
  /** Null for no plan. */
  shownPlannedMinor: number | null;
};

/**
 * Deletes a trip category. Its rows stay in the trip with none, and its plan goes.
 * As with a trip, nothing is deleted when another number of rows has it now, or when
 * it has another plan.
 */
export async function deleteTripCategory(
  store: TripStore,
  tripId: string,
  { id, shownTransactions, shownPlannedMinor }: ShownTripCategory,
): Promise<ActionResult> {
  if (![tripId, id].every(isStoredId)) return CATEGORY_NOT_DELETED;
  const [categories, transactions] = await Promise.all([
    store.categories(tripId),
    store.transactionsIn({ tripId, tripCategoryId: id }),
  ]);
  if (categories === null || transactions === null) return CATEGORY_NOT_DELETED;

  const stored = categories.find((category) => category.id === id);
  // As it is after a lost reply.
  if (stored === undefined) return DELETED;
  if (transactions !== shownTransactions) return CATEGORY_CHANGED;
  if (stored.plannedMinor !== shownPlannedMinor) return CATEGORY_PLAN_CHANGED;
  return (await store.removeCategory(id)) === "failed" ? CATEGORY_NOT_DELETED : DELETED;
}

/**
 * Saves the planned amounts that were typed, by trip category. One bad amount refuses
 * them all. A cleared amount is no plan again, which isn't a plan of zero.
 */
export async function savePlannedAmounts(
  store: TripStore,
  tripId: string,
  amounts: Readonly<Record<string, string>>,
): Promise<ActionResult> {
  if (!isStoredId(tripId) || typeof amounts !== "object" || amounts === null) {
    return PLANS_NOT_SAVED;
  }
  const typed: { id: string; plannedMinor: number | null }[] = [];
  for (const [id, text] of Object.entries(amounts)) {
    if (!isStoredId(id) || !isText(text)) return PLANS_NOT_SAVED;
    const check = checkAmount(text, currencyFor("US"));
    if (!check.ok) return BAD_AMOUNTS;
    typed.push({ id, plannedMinor: check.minor });
  }

  // Each write sets a whole amount, so none depends on another, and trying again is safe.
  const writes = await Promise.all(
    typed.map(({ id, plannedMinor }) => store.updateCategory(id, { plannedMinor })),
  );
  if (writes.length > 0 && writes.every((write) => write === "failed")) return PLANS_NOT_SAVED;
  if (writes.includes("failed")) return PLANS_PARTLY_SAVED;
  if (writes.includes("missing")) {
    return writes.includes("done") ? failure(`${PLAN_GONE} The others were.`) : failure(PLAN_GONE);
  }
  return { ok: true, notice: "Planned amounts saved." };
}
