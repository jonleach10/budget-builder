import { useEffect, useReducer, useState } from "react";
import { useSave } from "@/hooks/use-save";
import { useRowEditActions } from "@/features/transactions/rowEditActions";
import type { TransactionLine } from "@/features/transactions/transactionsScreenData";
import { changeSplitForm, openSplitForm, partsToSave, type SplitForm } from "./splitForm";
import { splitSavedNotice } from "./splitTexts";
import { useShopBills } from "./useShopBills";

/** The IDs of the form's controls that focus can move to. */
export function controlIds(formId: string) {
  return {
    label: (key: number) => `${formId}-label-${key}`,
    category: (key: number) => `${formId}-category-${key}`,
    add: `${formId}-add`,
    save: `${formId}-save`,
  };
}

function controlFor(
  focus: NonNullable<SplitForm["focus"]>,
  ids: ReturnType<typeof controlIds>,
): string {
  if (focus.to === "part") return ids.label(focus.key);
  if (focus.to === "category") return ids.category(focus.key);
  return ids[focus.to];
}

function open({ id, charge, split }: TransactionLine, categoryIds: readonly string[]) {
  return openSplitForm({ id, ...charge }, split?.parts ?? null, categoryIds);
}

/**
 * The Split form of one row: what's typed, the shop's earlier bills and the one
 * save. The row can change behind the dialog, so the split the form opened with is
 * kept, and a save names it.
 */
export function useSplitRow(
  line: TransactionLine,
  {
    formId,
    categoryIds,
    onSaved,
  }: {
    formId: string;
    categoryIds: readonly string[];
    onSaved: (notice: string) => void;
  },
) {
  const [form, change] = useReducer(changeSplitForm, null, () => open(line, categoryIds));
  const [shown] = useState(() => line.split?.parts.map(({ id }) => id) ?? null);
  const bills = useShopBills(line.id, change);
  const [saveError, setSaveError] = useState<string | null>(null);
  const { saving, run } = useSave();
  const { saveSplit } = useRowEditActions();
  const { focus } = form;

  // A button that did its work can be gone, and a new part is typed in next.
  useEffect(() => {
    if (focus === null) return;
    const ids = controlIds(formId);
    document.getElementById(controlFor(focus, ids))?.focus();
  }, [focus, formId]);

  function save() {
    const parts = partsToSave(form);
    if (parts === null) return;
    setSaveError(null);
    const { isNew, trips } = form;
    // A new part gets the row's own trip, so that's the one the form read.
    const rowTrip = isNew && trips !== null ? trips.forNew : undefined;
    run(
      () => saveSplit(line.id, { parts, shown, rowTrip }),
      (result) => {
        if (result.ok) onSaved(splitSavedNotice(line.date, parts.length, shown !== null));
        else setSaveError(result.message);
      },
    );
  }

  return { form, change, bills, shown, saving, saveError, save };
}
