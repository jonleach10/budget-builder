import { useRef, useState } from "react";
import { saveReimbursementAction } from "@/features/reimbursements/actions";
import type { RowTrip } from "@/features/trips/rowTrip";
import { useRowTrips } from "@/features/trips/useRowTrips";
import { useSave } from "@/hooks/use-save";
import { NO_REPLY } from "@/hooks/use-server-action";
import { editRowAction } from "./actions";
import type { RowEditChange } from "./optimisticRows";
import {
  comparedWith,
  editFrom,
  fieldsFor,
  isUnsaved,
  needsReload,
  reimbursementFrom,
  rowForm,
  sentAgain,
  shownRow,
} from "./rowEditForm";
import type { RowEdit } from "./rowEdits";
import type { TransactionLine } from "./transactionsScreenData";

const RELOAD_TO_CHECK =
  "This row wasn't saved, because an earlier save may have changed its type or payments. Reload the page, then open the row on Transactions.";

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
  const read = useRowTrips(line.id, line.type === "split");
  const [sentTrips, setSentTrips] = useState<readonly (RowTrip | null)[]>([]);
  const storedTrip = typeof read === "object" ? read.trip : undefined;
  const trips =
    typeof read === "object" && sentTrips.length > 0 ? { ...read, mayHaveLeft: true } : read;
  const [fields] = useState(() => rowForm(line));
  const opened = { ...fields, trip: storedTrip };
  const [typed, setForm] = useState(fields);
  const form = fieldsFor(line, typed);
  // Every field a save from this dialog has sent, stored or not.
  const sentRef = useRef<RowEdit>({});
  // The page comes with a save's reply, so after a lost one it still shows the old row.
  const lostReply = useRef(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const { saving, run } = useSave();

  function save() {
    setSaveError(null);
    const sent = sentRef.current;
    const isLineOld = hasLeft || lostReply.current;
    const start = comparedWith(opened, line, sent);
    if (isLineOld && needsReload(start, form, sent)) {
      setSaveError(RELOAD_TO_CHECK);
      return;
    }
    const reimbursement = reimbursementFrom(start, form);
    const edit: RowEdit = {
      ...(isLineOld ? sentAgain(sent, form) : {}),
      ...(reimbursement?.edit ?? editFrom(start, form)),
    };
    const shown = shownRow(line, storedTrip, sentTrips);
    const { trip } = edit;
    if (trip !== undefined) setSentTrips([...sentTrips, trip]);

    run(
      () => {
        sentRef.current = {
          ...sent,
          ...edit,
          ...(reimbursement === null ? {} : { type: "reimbursement" as const }),
        };
        return reimbursement === null
          ? editRowAction(line.id, edit, shown)
          : saveReimbursementAction(line.id, { links: reimbursement.links, edit, shown });
      },
      (result) => {
        if (!result.ok) {
          if (result === NO_REPLY) lostReply.current = true;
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
