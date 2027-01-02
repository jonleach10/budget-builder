"use server";

import { revalidatePath } from "next/cache";
import { requireSession, serverClient } from "@/features/auth/requireSession";
import { reportFrom } from "@/features/monitoring/report";
import type { ActionResult } from "@/lib/actionResult";
import { copyMonth, saveBudget, type BudgetStore, type SaveBudgetResult } from "./budgetChanges";
import { budgetStore } from "./budgetStore";

const report = reportFrom("/budget");

async function changeBudget<Result extends ActionResult>(
  change: (store: BudgetStore) => Promise<Result>,
): Promise<Result> {
  await requireSession();
  const result = await change(budgetStore(await serverClient(), report));
  revalidatePath("/budget");
  // The Overview screen shows the same budget.
  revalidatePath("/");
  return result;
}

export async function saveBudgetAction(
  month: string,
  country: string,
  amounts: Readonly<Record<string, string>>,
  before: Readonly<Record<string, string>>,
): Promise<SaveBudgetResult> {
  return changeBudget((store) => saveBudget(store, { month, country, amounts, before }));
}

/** Copying only inserts, so it never overwrites an amount in the month. */
export async function copyMonthAction(
  from: string,
  month: string,
  country: string,
): Promise<ActionResult> {
  return changeBudget((store) => copyMonth(store, { from, month, country }));
}
