"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { requireSession, serverClient } from "@/features/auth/requireSession";
import { currentMonth } from "@/features/budget/months";
import {
  fromReviewRow,
  REVIEW_COLUMNS,
  type ReviewRow,
} from "@/features/import/storedTransactions";
import { reportFrom } from "@/features/monitoring/report";
import type { RuleForm, RuleRow } from "@/features/rules/rules";
import { ruleStore } from "@/features/rules/ruleStore";
import { currentCountries } from "@/features/settings/currentCountries";
import {
  editRows,
  type RowEdit,
  type RowsResult,
} from "@/features/transactions/rowEdits";
import {
  rowEditStore,
  type WrittenRowsKept,
} from "@/features/transactions/rowEditStore";
import type { ActionResult } from "@/lib/actionResult";
import { settle, unsettle, type Settled } from "@/lib/settled";
import { confirmTransfer } from "./confirmTransfer";
import { labelGroup } from "./groupLabel";
import {
  readReviewSource,
  readReviewSourceAround,
  readShownRowsById,
} from "./loadReviewInbox";
import { inboxRuleOffer, type InboxRuleOffer } from "./ruleFromCorrection";
import {
  saveRuleFromInbox,
  sortByRule,
  undoRuleSort,
  type RuleSortDeps,
  type SaveRuleResult,
  type SortNotice,
  type SortUndo,
} from "./ruleSort";
import { transferStore } from "./transferStore";

const report = reportFrom("/review");

export type AcceptGroupResult =
  | RowsResult
  | (Extract<RowsResult, { ok: true }> & { offer: InboxRuleOffer });

/**
 * Gives a merchant group's rows one decision, through the shared write path.
 * When every row saved, it may offer a rule, worked out from what's now stored.
 */
export async function acceptGroupAction(
  ids: string[],
  edit: RowEdit,
): Promise<AcceptGroupResult> {
  await requireSession();
  const client = await serverClient();
  // The offer's reads run alongside the writes, and the writes give back the
  // rows they changed, so the offer costs no round trip after them.
  const reads = startOfferReads(client);
  const kept: WrittenRowsKept = { columns: REVIEW_COLUMNS, rows: [] };
  const result = await editRows(rowEditStore(client, report, kept), ids, edit);
  const offer =
    result.ok && result.saved === result.total
      ? await offerAfterAccept(reads, kept.rows as ReviewRow[], ids, edit)
      : null;
  // A failed batch can still have saved rows, so every screen refreshes.
  refreshScreens();
  return offer === null || !result.ok ? result : { ...result, offer };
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
  refreshScreens();
  return result;
}

type OfferReads = {
  source: ReturnType<typeof readReviewSourceAround>;
  rules: Promise<Settled<readonly RuleRow[] | null>>;
};

/**
 * Starts everything an accept's offer reads but the accepted rows: the rows
 * still in review, the confirmed categories, and the rules. Held, so a read the
 * accept never uses can't fail it.
 */
function startOfferReads(client: SupabaseClient): OfferReads {
  return {
    source: readReviewSourceAround(client, currentMonth(new Date()), currentCountries()),
    rules: settle(ruleStore(client, report).list()),
  };
}

/**
 * A failed read only loses the offer, never the accept. The accepted rows are
 * the ones the writes gave back, as they're now stored. Only a whole save gets
 * here, so they're every accepted row.
 */
async function offerAfterAccept(
  reads: OfferReads,
  written: readonly ReviewRow[],
  ids: string[],
  edit: RowEdit,
): Promise<InboxRuleOffer | null> {
  try {
    const source = await reads.source.finish(written.map(fromReviewRow));
    const rules = unsettle(await reads.rules);
    return rules === null ? null : inboxRuleOffer(source, rules, ids, edit);
  } catch (error) {
    report(error);
    return null;
  }
}

/** Marks the two rows the owner picked in a match as one transfer. */
export async function confirmTransferAction(
  ids: string[],
): Promise<ActionResult> {
  await requireSession();
  const result = await confirmTransfer(transferStore(await serverClient(), report), ids);
  // A transfer leaves Budget's totals, and a failure can leave a half pair.
  refreshScreens();
  return result;
}

async function sortDeps(): Promise<RuleSortDeps> {
  const client = await serverClient();
  return {
    rules: ruleStore(client, report),
    rows: rowEditStore(client, report),
    // With US Only, a rule's sort and its undo never reach a hidden German row.
    loadSource: async () => {
      try {
        return await readReviewSource(
          client,
          currentMonth(new Date()),
          currentCountries(),
          { forSorting: true },
        );
      } catch (error) {
        report(error);
        return null;
      }
    },
    loadRows: async (ids) => {
      try {
        return await readShownRowsById(client, ids, currentCountries());
      } catch (error) {
        report(error);
        return null;
      }
    },
  };
}

/** Adds a rule from the inbox, and sorts the rows in review it wins if asked. */
export async function addRuleFromInboxAction(
  form: RuleForm,
  sourceId: string,
  alsoSort: boolean,
): Promise<SaveRuleResult> {
  await requireSession();
  const result = await saveRuleFromInbox(await sortDeps(), form, sourceId, alsoSort);
  refreshScreens();
  return result;
}

/** Sort the Rest, or Sort N Rows with a rule that was already stored. */
export async function sortByRuleAction(
  ruleId: string,
  created: boolean,
): Promise<SortNotice> {
  await requireSession();
  const notice = await sortByRule(await sortDeps(), ruleId, created);
  refreshScreens();
  return notice;
}

/** Deletes the rule the inbox added and puts back the rows it sorted. */
export async function undoRuleSortAction(undo: SortUndo): Promise<SortNotice> {
  await requireSession();
  const notice = await undoRuleSort(await sortDeps(), undo);
  refreshScreens();
  return notice;
}

function refreshScreens(): void {
  revalidatePath("/review");
  revalidatePath("/transactions");
  revalidatePath("/budget");
  revalidatePath("/rules");
  revalidatePath("/overview");
  revalidatePath("/accounts");
}
