import type { SupabaseClient } from "@supabase/supabase-js";
import {
  fromReviewRow,
  REVIEW_COLUMNS,
  type ReviewRow,
} from "@/features/import/storedTransactions";
import type { Reporter } from "@/features/monitoring/reporter";
import type { RuleRow } from "@/features/rules/rules";
import { ruleStore } from "@/features/rules/ruleStore";
import { editRows, type RowEdit } from "@/features/transactions/rowEdits";
import {
  rowEditStore,
  type WrittenRowsKept,
} from "@/features/transactions/rowEditStore";
import { settle, unsettle, type Settled } from "@/lib/settled";
import {
  readReviewSource,
  readReviewSourceAround,
  readShownRowsById,
  type CountriesRead,
} from "./readInbox";
import {
  inboxRuleOffer,
  type AcceptGroupResult,
  type InboxRuleOffer,
} from "./ruleFromCorrection";
import type { RuleSortDeps } from "./ruleSort";

/** What the inbox's changes need from whoever runs them, such as a server action. */
export type ReviewContext = {
  client: SupabaseClient;
  report: Reporter;
  /** As YYYY-MM. */
  thisMonth: string;
  /** Read when it's needed, so a change that never asks can't fail on it. */
  countries: () => CountriesRead;
};

/**
 * Gives a merchant group's rows one decision, through the shared write path.
 * When every row saved, it may offer a rule, worked out from what's now stored.
 */
export async function acceptGroup(
  context: ReviewContext,
  ids: string[],
  edit: RowEdit,
): Promise<AcceptGroupResult> {
  // The offer's reads run alongside the writes, and the writes give back the
  // rows they changed, so the offer costs no round trip after them.
  const reads = startOfferReads(context);
  const kept: WrittenRowsKept = { columns: REVIEW_COLUMNS, rows: [] };
  const result = await editRows(rowEditStore(context.client, context.report, kept), ids, edit);
  if (!result.ok || result.saved !== result.total) return result;
  const offer = await offerAfterAccept(reads, kept.rows as ReviewRow[], { ids, edit }, context.report);
  return offer === null ? result : { ...result, offer };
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
function startOfferReads({ client, report, thisMonth, countries }: ReviewContext): OfferReads {
  return {
    source: readReviewSourceAround(client, thisMonth, countries()),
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
  { ids, edit }: { ids: string[]; edit: RowEdit },
  report: Reporter,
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

/** What a rule's sort from the inbox, and its undo, work with. */
export function ruleSortDeps({ client, report, thisMonth, countries }: ReviewContext): RuleSortDeps {
  return {
    rules: ruleStore(client, report),
    rows: rowEditStore(client, report),
    // With US Only, a rule's sort and its undo never reach a hidden German row.
    loadSource: async () => {
      try {
        return await readReviewSource(client, thisMonth, countries(), { forSorting: true });
      } catch (error) {
        report(error);
        return null;
      }
    },
    loadRows: async (ids) => {
      try {
        return await readShownRowsById(client, ids, countries());
      } catch (error) {
        report(error);
        return null;
      }
    },
  };
}
