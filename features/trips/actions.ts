"use server";

import { redirect } from "next/navigation";
import { requireSession, serverClient } from "@/features/auth/requireSession";
import { reportFrom } from "@/features/monitoring/report";
import type { ActionResult } from "@/lib/actionResult";
import { refreshRowScreens } from "@/lib/refreshScreens";
import {
  addTripCategory,
  createTrip,
  deleteTrip,
  deleteTripCategory,
  orderTripCategories,
  renameTrip,
  renameTripCategory,
  savePlannedAmounts,
  type AddTripCategoryResult,
  type CreateTripResult,
  type NewTripCategory,
  type ShownTripCategory,
} from "./tripChanges";
import { tripStore, type TripStore } from "./tripStore";
import { TRIPS_PATH } from "./tripsPaths";

const reportList = reportFrom("/trips");
const reportTrip = reportFrom("/trips/[id]");

/** A trip's name and its categories show wherever a row's trip can be chosen, so every screen refreshes. */
async function changeTrip<Result extends ActionResult>(
  change: (store: TripStore) => Promise<Result>,
): Promise<Result> {
  await requireSession();
  const result = await change(tripStore(await serverClient(), reportTrip));
  refreshRowScreens();
  return result;
}

export async function createTripAction(tabKey: string, name: string): Promise<CreateTripResult> {
  await requireSession();
  const result = await createTrip(tripStore(await serverClient(), reportList), tabKey, name);
  refreshRowScreens();
  return result;
}

export async function renameTripAction(id: string, name: string): Promise<ActionResult> {
  return changeTrip((store) => renameTrip(store, id, name));
}

/**
 * Goes to the list once it's deleted. The list takes the page's place, because the
 * browser's Back would open a trip that's gone.
 */
export async function deleteTripAction(
  id: string,
  shownTransactions: number,
): Promise<ActionResult> {
  const result = await changeTrip((store) => deleteTrip(store, id, shownTransactions));
  if (result.ok) redirect(TRIPS_PATH, "replace");
  return result;
}

export async function addTripCategoryAction(
  tripId: string,
  category: NewTripCategory,
): Promise<AddTripCategoryResult> {
  return changeTrip((store) => addTripCategory(store, tripId, category));
}

export async function renameTripCategoryAction(
  tripId: string,
  category: { id: string; name: string },
): Promise<ActionResult> {
  return changeTrip((store) => renameTripCategory(store, tripId, category));
}

export async function orderTripCategoriesAction(
  tripId: string,
  ids: readonly string[],
): Promise<ActionResult> {
  return changeTrip((store) => orderTripCategories(store, tripId, ids));
}

export async function deleteTripCategoryAction(
  tripId: string,
  category: ShownTripCategory,
): Promise<ActionResult> {
  return changeTrip((store) => deleteTripCategory(store, tripId, category));
}

export async function savePlannedAmountsAction(
  tripId: string,
  amounts: Readonly<Record<string, string>>,
): Promise<ActionResult> {
  return changeTrip((store) => savePlannedAmounts(store, tripId, amounts));
}
