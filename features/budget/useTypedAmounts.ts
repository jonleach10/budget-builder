import { useEffect, useState } from "react";
import { textInFields, useTakingOver } from "@/hooks/use-early-text";
import { withoutSent, withoutUnchanged, type AmountEdits } from "./amountEdits";
import type { BudgetLine, ReadyBudgetScreen } from "./budgetScreenData";
import { withSavedAmounts } from "./optimisticBudget";
import { afterAnswer, keepUnsaved, unsavedAmounts, whileShown } from "./unsavedAmounts";

/** Amounts typed before the page's code loaded. A line has two fields, one for each layout. */
function earlyAmounts(lines: readonly BudgetLine[]): AmountEdits {
  return Object.fromEntries(
    lines.flatMap(({ categoryId, amountInput }) => {
      const typed = textInFields(`[data-budget-for="${categoryId}"]`).find(
        (text) => text.trim() !== amountInput,
      );
      return typed === undefined ? [] : [[categoryId, typed]];
    }),
  );
}

/** Each amount as its field shows it, blank for none. */
function storedAmounts({ lines }: ReadyBudgetScreen): AmountEdits {
  return Object.fromEntries(lines.map(({ categoryId, amountInput }) => [categoryId, amountInput]));
}

/**
 * What the owner has typed and not saved, from before the page's code loaded and from
 * an earlier look at this month too. `screen` is what's stored, with no save ahead of
 * the server's answer.
 */
export function useTypedAmounts(month: string, screen: ReadyBudgetScreen) {
  const { country, currency, lines } = screen;
  const stored = storedAmounts(screen);
  const takingOver = useTakingOver();
  const [start] = useState(() => {
    if (country === null) return { edits: {}, replaced: {}, cameBack: false };
    return takingOver
      ? { edits: earlyAmounts(lines), replaced: {}, cameBack: false }
      : { ...unsavedAmounts(month, country, stored, currency), cameBack: true };
  });
  // Only what's been typed, so saved amounts always come from the server.
  const [edits, setEdits] = useState<AmountEdits>(start.edits);
  const [replaced, setReplaced] = useState<AmountEdits>(start.replaced);
  // One that's been saved isn't from earlier any more, also when its field is typed in again.
  const [earlier, setEarlier] = useState(() => (start.cameBack ? Object.keys(start.edits) : []));
  const waiting = earlier.filter((id) => Object.hasOwn(edits, id));
  if (waiting.length < earlier.length) setEarlier(waiting);

  useEffect(() => {
    if (country !== null) keepUnsaved(month, country, edits, stored);
  });
  useEffect(
    () => (country === null ? undefined : whileShown(month, country, setEdits)),
    [month, country],
  );

  return {
    stored,
    edits,
    setEdits,
    /** Typed on an earlier look, and not saved because a newer amount was. */
    replaced,
    /** How many amounts from an earlier look still wait to be saved. */
    waiting: waiting.length,
    /** Once a save has stored `sent`. */
    saved(sent: AmountEdits) {
      if (country === null) return;
      const after = storedAmounts(withSavedAmounts(screen, sent));
      const amounts = Object.fromEntries(Object.keys(sent).map((id) => [id, after[id]]));
      // All the edits, not only the ones sent, so the message about a
      // deleted category goes once the others are saved.
      afterAnswer(month, country, (current) => withoutSent(current, edits), amounts);
      setReplaced({});
    },
    /** Once a save has failed. */
    notSaved() {
      if (country === null) return;
      afterAnswer(month, country, (current) => withoutUnchanged(current, stored));
    },
  };
}
