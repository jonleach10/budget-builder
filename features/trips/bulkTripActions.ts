"use server";

import { requireSession, serverClient } from "@/features/auth/requireSession";
import { reportFrom } from "@/features/monitoring/report";
import { currentCountries } from "@/features/settings/currentCountries";
import { refreshRowScreens } from "@/lib/refreshScreens";
import type { AddRowsResult, RowInTrip } from "./bulkTrip";
import { bulkTripStore } from "./bulkTripStore";
import { loadRowsForTrip, type RowsForTripResult } from "./loadBulkTrip";
import type { RowTrip } from "./rowTrip";
import { addRowsToTrip } from "./saveBulkTrip";

/** Rows are selected on Transactions, so its reports name that screen. */
const report = reportFrom("/transactions");

/** What the dialog shows for the selected rows. An action, so no row's ID is in an address. It changes nothing. */
export async function loadRowsForTripAction(ids: readonly string[]): Promise<RowsForTripResult> {
  await requireSession();
  return loadRowsForTrip(await serverClient(), ids, currentCountries(), report);
}

/** Adds or moves the rows. It never takes one out of a trip. */
export async function addRowsToTripAction(
  rows: readonly RowInTrip[],
  trip: RowTrip,
): Promise<AddRowsResult> {
  await requireSession();
  const result = await addRowsToTrip(bulkTripStore(await serverClient(), report), rows, trip);
  // A refused save can still have added some of the rows.
  refreshRowScreens();
  return result;
}
