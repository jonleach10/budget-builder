import { useRef, useState } from "react";
import { saveReimbursementAction } from "@/features/reimbursements/actions";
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
  { onClose, onSaved, onSaving }: EditRowEvents,
) {
  const [opened] = useState(() => rowForm(line));
  const [typed, setForm] = useState(opened);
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
    const isLineOld = lostReply.current;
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
    const shown = shownRow(line);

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

  return { form, setForm, unsaved: isUnsaved(line, opened, form), saveError, saving, save };
}
