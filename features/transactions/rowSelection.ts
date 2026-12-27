import { useCallback, useState } from "react";
import type { TransactionLine } from "./transactionsScreenData";

type RowIds = ReadonlySet<string>;

/** The rows selected in one month, by ID. */
type HeldSelection = { month: string; ids: RowIds };

const NONE: RowIds = new Set();

/** A split row is in no trip itself, so there's nothing to select it for. */
export function canSelect({ type }: Pick<TransactionLine, "type">): boolean {
  return type !== "split";
}

/** Also false for a row that was split after it was selected. */
export function isSelected(line: Pick<TransactionLine, "id" | "type">, ids: RowIds): boolean {
  return ids.has(line.id) && canSelect(line);
}

/** Only rows among `lines`, the ones on screen, whatever else was selected before a filter. */
export function selectedLines(lines: readonly TransactionLine[], ids: RowIds): TransactionLine[] {
  return lines.filter((line) => isSelected(line, ids));
}

export function withSelected(ids: RowIds, id: string, on: boolean): RowIds {
  const next = new Set(ids);
  if (on) next.add(id);
  else next.delete(id);
  return next;
}

/** What stays selected once these rows are done with: the ones a filter or the search hid. */
export function without(ids: RowIds, lines: readonly Pick<TransactionLine, "id">[]): RowIds {
  const done = new Set(lines.map(({ id }) => id));
  return new Set([...ids].filter((id) => !done.has(id)));
}

/** Another month starts with none, and so does this one after a visit to another. */
export function selectionIn(held: HeldSelection, month: string): HeldSelection {
  return held.month === month ? held : { month, ids: NONE };
}

/**
 * The rows selected on Transactions. `selected` holds only rows from `lines`, the ones
 * on screen, so a row that a filter or the search hides is never counted or saved. It's
 * selected again once it shows again, so rows can be found with one search after another.
 */
export function useRowSelection(month: string, lines: readonly TransactionLine[]) {
  const [stored, setHeld] = useState<HeldSelection>({ month, ids: NONE });
  const held = selectionIn(stored, month);
  if (held !== stored) setHeld(held);

  // The same function every time, so typing in the search doesn't draw the rows again.
  const select = useCallback(
    (id: string, on: boolean) =>
      setHeld((current) => ({ ...current, ids: withSelected(current.ids, id, on) })),
    [],
  );

  return {
    ids: held.ids,
    selected: selectedLines(lines, held.ids),
    select,
    clear: () => setHeld({ month, ids: NONE }),
    /** After a save. A row that wasn't in it is still selected, so it isn't lost unseen. */
    forget: (done: readonly TransactionLine[]) =>
      setHeld((current) => ({ ...current, ids: without(current.ids, done) })),
  };
}
