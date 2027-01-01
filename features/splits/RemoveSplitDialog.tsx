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
import { useRowEditActions } from "@/features/transactions/rowEditActions";
import { useSave } from "@/hooks/use-save";
import type { PartTrips } from "./partTrips";
import type { ShownSplit } from "./saveSplit";
import { removeText } from "./splitTexts";

/** Says what goes with the split before it's taken away, because none of it comes back. */
export function RemoveSplitDialog({
  open,
  rowId,
  shown,
  trips,
  onClose,
  onRemoved,
}: {
  open: boolean;
  rowId: string;
  /** The split the form opened with, so a newer one isn't removed unseen. */
  shown: NonNullable<ShownSplit>;
  /** The stored parts' trips. What was chosen in the form and not saved doesn't count. */
  trips: PartTrips | null;
  onClose: () => void;
  onRemoved: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const { saving, run } = useSave();
  const { removeSplit } = useRowEditActions();

  function close() {
    setError(null);
    onClose();
  }

  function handleRemove() {
    setError(null);
    run(
      () => removeSplit(rowId, shown),
      (result) => {
        if (result.ok) onRemoved();
        else setError(result.message);
      },
    );
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) close();
      }}>
      <DialogContent role="alertdialog">
        <DialogTitle>Remove Split</DialogTitle>
        <DialogDescription>{removeText(shown.length, trips)}</DialogDescription>
        <DialogFields saving={saving}>
          <FieldError message={error} />
          <DialogFooter>
            <OutlineButton onClick={close}>Cancel</OutlineButton>
            <DangerButton onClick={handleRemove}>
              {saving ? "Removing..." : "Remove Split"}
            </DangerButton>
          </DialogFooter>
        </DialogFields>
      </DialogContent>
    </Dialog>
  );
}
