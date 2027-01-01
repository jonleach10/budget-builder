"use client";

import { useState } from "react";
import { DangerButton, OutlineButton } from "@/components/ui/action-buttons";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFields,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { FieldError } from "@/components/ui/notice";
import { useSave } from "@/hooks/use-save";
import type { ActionResult } from "@/lib/actionResult";

type DeleteRuleDialogProps = {
  /** The rule to delete. The dialog is closed when this is null. */
  ruleId: string | null;
  deleteRule: (id: string) => Promise<ActionResult>;
  onClose: () => void;
  /**
   * Called as the delete is sent, so the list behind can drop the rule at
   * once. The dialog itself stays open until the server answers.
   */
  onDeleting?: (ruleId: string) => void;
};

export function DeleteRuleDialog({
  ruleId,
  deleteRule,
  onClose,
  onDeleting,
}: DeleteRuleDialogProps) {
  const [error, setError] = useState<string | null>(null);
  const { saving, run } = useSave();

  function close() {
    setError(null);
    onClose();
  }

  function handleDelete() {
    if (ruleId === null) return;
    setError(null);

    run(
      () => deleteRule(ruleId),
      (result) => {
        if (result.ok) close();
        else setError(result.message);
      },
      () => onDeleting?.(ruleId),
    );
  }

  return (
    <Dialog
      open={ruleId !== null}
      onOpenChange={(open) => {
        if (!open) close();
      }}>
      <DialogContent role="alertdialog">
        <DialogTitle>Delete Rule</DialogTitle>
        <DialogDescription>
          Future imports won&apos;t use this rule. Rows it already sorted
          don&apos;t change.
        </DialogDescription>
        <DialogFields saving={saving}>
          <FieldError message={error} />
          <DialogFooter>
            <OutlineButton onClick={close}>Cancel</OutlineButton>
            <DangerButton onClick={handleDelete}>
              {saving ? "Deleting..." : "Delete Rule"}
            </DangerButton>
          </DialogFooter>
        </DialogFields>
      </DialogContent>
    </Dialog>
  );
}
