import type { ReactNode } from "react";
import { RowEditActionsProvider, type RowEditActions } from "../rowEditActions";

const notAsked = () => Promise.reject(new Error("This test asks for nothing."));

/** For a test that looks at a screen and sends nothing. */
export const ROW_ACTIONS: RowEditActions = {
  editRow: notAsked,
  loadPayments: notAsked,
  saveReimbursement: notAsked,
  saveSplit: notAsked,
  removeSplit: notAsked,
};

/** A row's dialog by itself, inside what its screen gives it. */
export function withRowActions(children: ReactNode) {
  return <RowEditActionsProvider actions={ROW_ACTIONS}>{children}</RowEditActionsProvider>;
}
