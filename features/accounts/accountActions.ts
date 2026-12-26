"use server";

import { revalidatePath } from "next/cache";
import { requireSession, serverClient } from "@/features/auth/requireSession";
import { reportFrom } from "@/features/monitoring/report";
import type { ActionResult } from "@/lib/actionResult";
import {
  addAccount,
  renameAccount,
  type AddAccountResult,
  type NewAccountInput,
} from "./accountChanges";
import { accountStore } from "./accountStore";

/** Setup saves here too, and its reports name Accounts, because an action isn't told its page. */
const report = reportFrom("/accounts");

/**
 * Accounts show on Accounts, Import's matching, Transactions' filter, the Review
 * Inbox and Overview, and on the setup page, so every page is refreshed.
 */
function refreshPages(): void {
  revalidatePath("/", "layout");
}

export async function addAccountAction(
  input: NewAccountInput,
): Promise<AddAccountResult> {
  await requireSession();
  // A call from outside the form can send anything; addAccount checks each field.
  const fields: NewAccountInput =
    typeof input === "object" && input !== null
      ? input
      : { kind: "", name: "", lastFour: "" };
  const result = await addAccount(accountStore(await serverClient(), report), fields);
  if (result.ok) refreshPages();
  return result;
}

/** Changes only the name: imports match on the rest. */
export async function renameAccountAction(
  id: string,
  name: string,
): Promise<ActionResult> {
  await requireSession();
  const result = await renameAccount(accountStore(await serverClient(), report), id, name);
  if (result.ok) refreshPages();
  return result;
}
