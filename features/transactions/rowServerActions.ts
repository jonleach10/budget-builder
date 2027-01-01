import {
  loadPaymentsAction,
  saveReimbursementAction,
} from "@/features/reimbursements/actions";
import { removeSplitAction, saveSplitAction } from "@/features/splits/actions";
import { editRowAction } from "./actions";
import type { RowEditActions } from "./rowEditActions";

/** The server's answers to what a row asks for, for each page that lists rows. */
export const ROW_SERVER_ACTIONS: RowEditActions = {
  editRow: editRowAction,
  loadPayments: loadPaymentsAction,
  saveReimbursement: saveReimbursementAction,
  saveSplit: saveSplitAction,
  removeSplit: removeSplitAction,
};
