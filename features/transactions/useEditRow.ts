import { useRef, useState } from "react";
import { saveReimbursementAction } from "@/features/reimbursements/actions";
import { useRowTrips } from "@/features/trips/useRowTrips";
import { useSave } from "@/hooks/use-save";
import { editRowAction } from "./actions";
import type { RowEditChange } from "./optimisticRows";
import {
  comparedWith,
  editFrom,
  fieldsFor,
  isUnsaved,
  reimbursementFrom,
  rowForm,
  sentAgain,
  shownRow,
} from "./rowEditForm";
import type { RowEdit } from "./rowEdits";
import type { TransactionLine } from "./transactionsScreenData";

export type EditRowEvents = {
  /** The page no longer has the row, so `line` is what it held when Edit was clicked. */
  hasLeft?: boolean;
  onClose: () => void;
  /** Called with the row after it saved, before the dialog closes. */
  onSaved?: (line: TransactionLine) => void;
  /**
   * Called as Save Row sends the edit, so the list behind can show it at once.
   * It's undone by itself if the save fails.
   */
  onSaving?: (change: RowEditChange) => void;
};

/**
 * Edit Row's fields, and the one save that stores them. A reimbursement goes
 * through its own function, with its payments and the rest of the edit in the
 * same request.
 */
export function useEditRow(
  line: TransactionLine,
  { hasLeft = false, onClose, onSaved, onSaving }: EditRowEvents,
) {
  const trips = useRowTrips(line.id, line.type === "split");
  const storedTrip = typeof trips === "object" ? trips.trip : undefined;
  const [fields] = useState(() => rowForm(line));
  const opened = { ...fields, trip: storedTrip };
  const [typed, setForm] = useState(fields);
  const form = fieldsFor(line, typed);
  // Every field a save from this dialog has sent, stored or not.
  const sentRef = useRef<RowEdit>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const { saving, run } = useSave();

  function save() {
    setSaveError(null);
    const start = comparedWith(opened, line, sentRef.current);
    const reimbursement = reimbursementFrom(start, form);
    const edit = {
      ...(hasLeft ? sentAgain(sentRef.current, form) : {}),
      ...(reimbursement?.edit ?? editFrom(start, form)),
    };
    const shown = shownRow(line, storedTrip, sentRef.current);

    run(
      () => {
        sentRef.current = {
          ...sentRef.current,
          ...edit,
          ...(reimbursement === null ? {} : { type: "reimbursement" as const }),
        };
        return reimbursement === null
          ? editRowAction(line.id, edit, shown)
          : saveReimbursementAction(line.id, { links: reimbursement.links, edit, shown });
      },
      (result) => {
        if (!result.ok) {
          setSaveError(result.message);
          return;
        }
        onSaved?.(line);
        onClose();
      },
      () => onSaving?.({ id: line.id, edit, reimbursement: reimbursement !== null }),
    );
  }

  const unsaved = isUnsaved(line, opened, form);
  return { form, setForm, trips, unsaved, saveError, saving, save };
}
