"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { PaymentsResult } from "@/features/reimbursements/choosePayments";
import type { ReimbursementSave } from "@/features/reimbursements/saveReimbursement";
import type { ShownSplit, SplitSave } from "@/features/splits/saveSplit";
import type { ActionResult } from "@/lib/actionResult";
import type { RowEdit, ShownRow } from "./rowEdits";

/** What a row and its dialogs ask for, on every screen that lists rows. */
export type RowEditActions = {
  editRow: (id: string, edit: RowEdit, shown?: ShownRow) => Promise<ActionResult>;
  /** What Choose Payment shows for a row. It changes nothing. */
  loadPayments: (id: string) => Promise<PaymentsResult>;
  saveReimbursement: (id: string, save: ReimbursementSave) => Promise<ActionResult>;
  saveSplit: (id: string, save: SplitSave) => Promise<ActionResult>;
  removeSplit: (id: string, shown: ShownSplit) => Promise<ActionResult>;
};

const Actions = createContext<RowEditActions | null>(null);

/** A screen gives its rows their actions once, and the dialogs inside each other find them. */
export function RowEditActionsProvider({
  actions,
  children,
}: {
  actions: RowEditActions;
  children: ReactNode;
}) {
  return <Actions value={actions}>{children}</Actions>;
}

export function useRowEditActions(): RowEditActions {
  const actions = useContext(Actions);
  if (actions === null) throw new Error("A row needs a RowEditActionsProvider around it.");
  return actions;
}
