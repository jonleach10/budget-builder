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
  // What was stored when those from earlier were typed, and since, what this page saved.
  const [before, setBefore] = useState(stored);
  const [earlier, setEarlier] = useState(() => (start.cameBack ? Object.keys(start.edits) : []));
  const waiting = earlier.filter((id) => Object.hasOwn(edits, id));
  if (waiting.length < earlier.length) setEarlier(waiting);
  const waitingFrom = Object.fromEntries(waiting.map((id) => [id, before[id]]));

  useEffect(() => {
    if (country !== null) keepUnsaved(month, country, edits, { ...stored, ...waitingFrom });
  });
  useEffect(
    () =>
      country === null
        ? undefined
        : whileShown(month, country, (change, saved) => {
            setEdits(change);
            setBefore((current) => ({ ...current, ...saved }));
          }),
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
    /** What to send with a save, so an amount from an earlier look isn't put over a newer one. */
    before: waitingFrom,
    /** Once a save has stored `sent`, but for those in `newer`. */
    saved(sent: AmountEdits, newer: readonly string[] = []) {
      if (country === null) return;
      const late = Object.fromEntries(newer.map((id) => [id, sent[id]]));
      const written = withoutSent(sent, late);
      const after = storedAmounts(withSavedAmounts(screen, written));
      const amounts = Object.fromEntries(Object.keys(written).map((id) => [id, after[id]]));
      // All the edits, not only the ones sent, so the message about a
      // deleted category goes once the others are saved.
      const done = withoutSent(edits, late);
      afterAnswer(month, country, (current) => withoutSent(current, done), amounts);
      // Here only. A later look at the month finds out by itself, as it opens or saves.
      setEdits((current) => withoutSent(current, late));
      // A cleared field has no text to name.
      setReplaced(Object.fromEntries(Object.entries(late).filter(([, text]) => text.trim() !== "")));
    },
    /** Once a save has failed. */
    notSaved() {
      if (country === null) return;
      afterAnswer(month, country, (current) => withoutUnchanged(current, stored));
    },
  };
}
