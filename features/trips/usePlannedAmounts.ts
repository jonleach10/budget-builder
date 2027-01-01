import { useState } from "react";
import type { NoticeMessage } from "@/components/ui/notice";
import {
  editAmount,
  editsToSend,
  goneEdits,
  withoutSent,
  withoutUnchanged,
  type AmountEdits,
} from "@/features/budget/amountEdits";
import { checkAmount } from "@/features/budget/amountInput";
import { currencyFor } from "@/features/budget/budget";
import { deletedCategoryText } from "@/features/budget/screenText";
import { useServerAction } from "@/hooks/use-server-action";
import { savePlannedAmountsAction } from "./actions";
import type { TripPage } from "./tripPage";

/** The header's button sends the form that's further down the page. */
export const PLAN_FORM_ID = "planned-amounts";

export type PlannedAmounts = {
  textOf: (id: string) => string;
  /** Only once a save was tried, so typing isn't called wrong half way. */
  errorOf: (id: string) => string | null;
  type: (id: string, text: string) => void;
  save: () => void;
  saving: boolean;
  /** What was typed for trip categories that have been deleted since. */
  gone: string[];
};

/**
 * What's typed in the Planned fields, and the one save for all of them. Only what was
 * typed is held and sent, because another device can have changed the others.
 */
export function usePlannedAmounts(
  { id: tripId, categories }: TripPage,
  show: (message: NoticeMessage | null) => void,
): PlannedAmounts {
  const [edits, setEdits] = useState<AmountEdits>({});
  // Kept by ID, because a deleted trip category's name goes with it.
  const [names, setNames] = useState<Readonly<Record<string, string>>>({});
  const [showErrors, setShowErrors] = useState(false);
  const { pending, run } = useServerAction();

  const stored: AmountEdits = Object.fromEntries(
    categories.flatMap(({ id, plannedInput }) => (id === null ? [] : [[id, plannedInput] as const])),
  );
  const textOf = (id: string) => edits[id] ?? stored[id] ?? "";

  return {
    textOf,
    errorOf(id) {
      if (!showErrors) return null;
      const check = checkAmount(textOf(id), currencyFor("US"));
      return check.ok ? null : check.message;
    },
    type(id, text) {
      const name = categories.find((category) => category.id === id)?.name ?? "";
      setEdits((current) => editAmount(current, id, text, [stored[id] ?? ""]));
      setNames((current) => ({ ...current, [id]: name }));
    },
    save() {
      const sent = editsToSend(edits, stored);
      setShowErrors(true);
      show(null);
      run(
        () => savePlannedAmountsAction(tripId, sent),
        (result) => {
          if (!result.ok) {
            show({ tone: "error", text: result.message });
            setEdits((current) => withoutUnchanged(current, stored));
            return;
          }
          show({ tone: "done", text: result.notice ?? "" });
          setEdits((current) => withoutSent(current, edits));
          setShowErrors(false);
        },
      );
    },
    saving: pending,
    gone: Object.entries(goneEdits(edits, stored)).map(([id, text]) =>
      deletedCategoryText(names[id], text),
    ),
  };
}
