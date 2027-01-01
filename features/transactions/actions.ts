"use server";

import { requireSession, serverClient } from "@/features/auth/requireSession";
import { reportFrom } from "@/features/monitoring/report";
import type { ActionResult } from "@/lib/actionResult";
import { refreshRowScreens } from "@/lib/refreshScreens";
import { editRow, type RowEdit, type ShownRow } from "./rowEdits";
import { rowEditStore } from "./rowEditStore";

/** The Review Inbox saves here too, and its reports name Transactions, because an action isn't told its page. */
const report = reportFrom("/transactions");

/**
 * With `shown`, the row as the screen showed it, a row that hasn't changed
 * since is saved with no read first.
 */
export async function editRowAction(
  id: string,
  edit: RowEdit,
  shown?: ShownRow,
): Promise<ActionResult> {
  await requireSession();
  const result = await editRow(rowEditStore(await serverClient(), report), id, edit, shown);
  // A failed save can still clear a pair.
  refreshRowScreens();
  return result;
}
