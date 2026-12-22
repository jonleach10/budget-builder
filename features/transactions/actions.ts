"use server";

import { revalidatePath } from "next/cache";
import { requireSession, serverClient } from "@/features/auth/requireSession";
import type { ActionResult } from "@/lib/actionResult";
import { editRow, type RowEdit, type ShownRow } from "./rowEdits";
import { rowEditStore } from "./rowEditStore";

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
  const result = await editRow(rowEditStore(await serverClient()), id, edit, shown);
  revalidatePath("/transactions");
  revalidatePath("/review");
  // Budget, Overview, Accounts and Rules' share count these rows, and a failed
  // save can still clear a pair.
  revalidatePath("/budget");
  revalidatePath("/");
  revalidatePath("/accounts");
  revalidatePath("/rules");
  return result;
}
