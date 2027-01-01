import type { Metadata } from "next";
import { requireSession } from "@/features/auth/requireSession";
import { currentMonth } from "@/features/budget/months";
import {
  acceptGroupAction,
  addRuleFromInboxAction,
  confirmTransferAction,
  labelGroupAction,
  sortByRuleAction,
  undoRuleSortAction,
} from "@/features/review/actions";
import { loadReviewInbox } from "@/features/review/loadReviewInbox";
import { ReviewScreen } from "@/features/review/ReviewScreen";
import { readReviewSection } from "@/features/review/sections";
import { addRuleAction, editRuleAction } from "@/features/rules/actions";
import { currentCountries } from "@/features/settings/currentCountries";
import { ROW_SERVER_ACTIONS } from "@/features/transactions/rowServerActions";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export const metadata: Metadata = { title: "Review Inbox" };

export default async function ReviewPage({ searchParams }: PageProps) {
  await requireSession();

  return (
    <ReviewScreen
      inbox={await loadReviewInbox(
        currentMonth(new Date()),
        currentCountries(),
      )}
      section={readReviewSection(await searchParams)}
      actions={{
        rows: ROW_SERVER_ACTIONS,
        groups: {
          acceptGroup: acceptGroupAction,
          labelGroup: labelGroupAction,
          addRuleFromInbox: addRuleFromInboxAction,
          sortByRule: sortByRuleAction,
          undoRuleSort: undoRuleSortAction,
          addRule: addRuleAction,
          editRule: editRuleAction,
        },
        confirmTransfer: confirmTransferAction,
      }}
    />
  );
}
