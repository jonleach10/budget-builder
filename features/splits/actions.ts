"use server";

import { revalidatePath } from "next/cache";
import { requireSession, serverClient } from "@/features/auth/requireSession";
import { reportFrom } from "@/features/monitoring/report";
import type { ActionResult } from "@/lib/actionResult";
import { removeSplit, saveSplit, type ShownSplit, type SplitSave } from "./saveSplit";
import { splitStore } from "./splitStore";

/** Review opens the form too, and its reports name Transactions, as Edit Row's do. */
const report = reportFrom("/transactions");

/** Money moves between categories, and into and out of Review. */
function refreshScreens(): void {
  for (const path of ["/transactions", "/review", "/budget", "/", "/accounts", "/rules"]) {
    revalidatePath(path);
  }
}

/** Splits a row, or changes its parts, all or nothing. */
export async function saveSplitAction(id: string, save: SplitSave): Promise<ActionResult> {
  await requireSession();
  const result = await saveSplit(splitStore(await serverClient(), report), id, save);
  refreshScreens();
  return result;
}

/** Takes a row's split away. `shown` is the split the form opened with. */
export async function removeSplitAction(id: string, shown: ShownSplit): Promise<ActionResult> {
  await requireSession();
  const result = await removeSplit(splitStore(await serverClient(), report), id, shown);
  refreshScreens();
  return result;
}
