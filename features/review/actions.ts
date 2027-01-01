"use server";

import { requireSession, serverClient } from "@/features/auth/requireSession";
import { currentMonth } from "@/features/budget/months";
import { reportFrom } from "@/features/monitoring/report";
import type { RuleForm } from "@/features/rules/rules";
import { currentCountries } from "@/features/settings/currentCountries";
import type { RowEdit, RowsResult } from "@/features/transactions/rowEdits";
import { rowEditStore } from "@/features/transactions/rowEditStore";
import type { ActionResult } from "@/lib/actionResult";
import { refreshRowScreens } from "@/lib/refreshScreens";
import { confirmTransfer } from "./confirmTransfer";
import { labelGroup } from "./groupLabel";
import { acceptGroup, ruleSortDeps, type ReviewContext } from "./reviewChanges";
import type { AcceptGroupResult } from "./ruleFromCorrection";
import {
  saveRuleFromInbox,
  sortByRule,
  undoRuleSort,
  type SaveRuleResult,
  type SortNotice,
  type SortUndo,
} from "./ruleSort";
import { transferStore } from "./transferStore";

const report = reportFrom("/review");

/** What the inbox's changes work with, as the logged-in user and on today's date. */
async function serverContext(): Promise<ReviewContext> {
  return {
    client: await serverClient(),
    report,
    thisMonth: currentMonth(new Date()),
    countries: currentCountries,
  };
}

/** Gives a merchant group's rows one decision, and may offer a rule for it. */
export async function acceptGroupAction(
  ids: string[],
  edit: RowEdit,
): Promise<AcceptGroupResult> {
  await requireSession();
  const result = await acceptGroup(await serverContext(), ids, edit);
  // A failed batch can still have saved rows, so every screen refreshes.
  refreshRowScreens();
  return result;
}

/**
 * Change All: gives a merchant group's rows one label, through the shared
 * write path. The rows stay in review, and no rule is offered.
 */
export async function labelGroupAction(
  ids: string[],
  label: string,
): Promise<RowsResult> {
  await requireSession();
  const result = await labelGroup(rowEditStore(await serverClient(), report), ids, label);
  // A label shows wherever the row does, and a failed batch can still save some.
  refreshRowScreens();
  return result;
}

/** Marks the two rows the owner picked in a match as one transfer. */
export async function confirmTransferAction(
  ids: string[],
): Promise<ActionResult> {
  await requireSession();
  const result = await confirmTransfer(transferStore(await serverClient(), report), ids);
  // A transfer leaves Budget's totals, and a failure can leave a half pair.
  refreshRowScreens();
  return result;
}

/** Adds a rule from the inbox, and sorts the rows in review it wins if asked. */
export async function addRuleFromInboxAction(
  form: RuleForm,
  sourceId: string,
  alsoSort: boolean,
): Promise<SaveRuleResult> {
  await requireSession();
  const result = await saveRuleFromInbox(ruleSortDeps(await serverContext()), form, sourceId, alsoSort);
  refreshRowScreens();
  return result;
}

/** Sort the Rest, or Sort N Rows with a rule that was already stored. */
export async function sortByRuleAction(
  ruleId: string,
  created: boolean,
): Promise<SortNotice> {
  await requireSession();
  const notice = await sortByRule(ruleSortDeps(await serverContext()), ruleId, created);
  refreshRowScreens();
  return notice;
}

/** Deletes the rule the inbox added and puts back the rows it sorted. */
export async function undoRuleSortAction(undo: SortUndo): Promise<SortNotice> {
  await requireSession();
  const notice = await undoRuleSort(ruleSortDeps(await serverContext()), undo);
  refreshRowScreens();
  return notice;
}
