"use server";

import { revalidatePath } from "next/cache";
import { requireSession, serverClient } from "@/features/auth/requireSession";
import { addDays } from "@/features/fx/dates";
import { reportFrom } from "@/features/monitoring/report";
import type { ActionResult } from "@/lib/actionResult";
import {
  correctBalance,
  deleteBalance,
  enterBalance,
  type DayBalance,
  type NewBalance,
  type SavingsChangeStore,
  type ShownEntry,
} from "./savingsChanges";
import { savingsWrites } from "./savingsWrites";

const report = reportFrom("/settings");

/** The owner's day can be one ahead of the server's, which is in UTC. */
const newestDay = () => addDays(new Date().toISOString().slice(0, 10), 1);

/** Settings lists the balances, and the Overview works its figures out from them. */
async function change(
  write: (store: SavingsChangeStore) => Promise<ActionResult>,
): Promise<ActionResult> {
  await requireSession();
  const result = await write(savingsWrites(await serverClient(), report));
  revalidatePath("/settings");
  revalidatePath("/");
  return result;
}

export async function enterBalanceAction(entered: NewBalance): Promise<ActionResult> {
  return change((store) => enterBalance(store, entered, newestDay()));
}

export async function correctBalanceAction(
  shown: ShownEntry,
  balance: DayBalance,
): Promise<ActionResult> {
  return change((store) => correctBalance(store, shown, { balance, newestDay: newestDay() }));
}

export async function deleteBalanceAction(shown: ShownEntry): Promise<ActionResult> {
  return change((store) => deleteBalance(store, shown));
}
