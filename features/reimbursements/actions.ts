"use server";

import { revalidatePath } from "next/cache";
import { requireSession, serverClient } from "@/features/auth/requireSession";
import { reportFrom } from "@/features/monitoring/report";
import { currentCountries } from "@/features/settings/currentCountries";
import { rowEditStore } from "@/features/transactions/rowEditStore";
import type { ActionResult } from "@/lib/actionResult";
import type { PaymentsToChoose } from "./choosePayments";
import { loadPaymentsToChoose } from "./loadPayments";
import { reimbursementStore } from "./reimbursementStore";
import { saveReimbursement, type ReimbursementSave } from "./saveReimbursement";

/** Review opens these too, and its reports name Transactions, as Edit Row's do. */
const report = reportFrom("/transactions");

type PaymentsResult =
  | { ok: true; payments: PaymentsToChoose }
  | { ok: false; message: string };

/** What Choose Payment shows for a row. It changes nothing. */
export async function loadPaymentsAction(id: string): Promise<PaymentsResult> {
  await requireSession();
  const payments = await loadPaymentsToChoose(
    await serverClient(),
    id,
    currentCountries(),
    report,
  );
  return payments === null
    ? { ok: false, message: "The payments can't be loaded. Close this, then try again." }
    : { ok: true, payments };
}

/** Saves a row as a reimbursement, with its payments and what else Edit Row changed. */
export async function saveReimbursementAction(
  id: string,
  save: ReimbursementSave,
): Promise<ActionResult> {
  await requireSession();
  const client = await serverClient();
  const result = await saveReimbursement(
    { rows: rowEditStore(client, report), reimbursements: reimbursementStore(client, report) },
    id,
    save,
  );
  // Money moves between months and accounts, and a failed save can still have
  // stored a label or cleared a pair.
  for (const path of ["/transactions", "/review", "/budget", "/", "/accounts", "/rules"]) {
    revalidatePath(path);
  }
  return result;
}
