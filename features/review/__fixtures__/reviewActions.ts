import { ROW_ACTIONS } from "@/features/transactions/__fixtures__/rowEditActions";
import type { ReviewActions } from "../ReviewScreen";

const notAsked = () => Promise.reject(new Error("This test asks for nothing."));

/** For a test that looks at the inbox and sends nothing. */
export const REVIEW_ACTIONS: ReviewActions = {
  rows: ROW_ACTIONS,
  groups: {
    acceptGroup: notAsked,
    labelGroup: notAsked,
    addRuleFromInbox: notAsked,
    sortByRule: notAsked,
    undoRuleSort: notAsked,
    addRule: notAsked,
    editRule: notAsked,
  },
  confirmTransfer: notAsked,
};
