"use client";

import { useEffect, useRef, type RefObject } from "react";
import { OutlineButton } from "@/components/ui/action-buttons";
import { Button } from "@/components/ui/button";
import type { TransactionLine } from "@/features/transactions/transactionsScreenData";
import { cn } from "@/lib/utils";
import { AddToTripDialog, type AddRowsToTrip } from "./AddToTripDialog";
import type { RowsForTripResult } from "./loadBulkTrip";
import { selectedText } from "./bulkTripTexts";
import { useRowsForTrip } from "./useRowsForTrip";

/**
 * Says how many rows are selected, at the foot of the screen. It's fixed there, not
 * sticky, because the page scrolls in the window and the app's main area would hold a
 * sticky one. The space above it is as high as the bar, so it never covers the last row.
 * It's always rendered, so a screen reader announces the count when it changes.
 */
export function SelectionBar({
  rows,
  bar,
  onClear,
  onAdd,
}: {
  rows: number;
  /** Takes the keyboard when the bar's own buttons go. */
  bar: RefObject<HTMLDivElement | null>;
  onClear: () => void;
  onAdd: () => void;
}) {
  const hasRows = rows > 0;
  return (
    <>
      {hasRows && <div aria-hidden="true" className="h-20 shrink-0" />}
      <div
        ref={bar}
        role={hasRows ? "region" : undefined}
        aria-label={hasRows ? "Selection" : undefined}
        tabIndex={-1}
        className="pointer-events-none fixed inset-x-0 bottom-0 z-10 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] outline-none md:left-(--sidebar-width) md:px-8 md:group-has-[[data-state=collapsed]]/sidebar-wrapper:left-(--sidebar-width-icon)">
        <div
          className={cn(
            "mx-auto flex max-w-[1040px] flex-wrap items-center justify-between gap-x-3 gap-y-2",
            hasRows && "pointer-events-auto rounded-2xl bg-popover px-4 py-3 shadow-modal",
          )}>
          <p
            aria-live="polite"
            aria-atomic="true"
            className="text-body-sm whitespace-nowrap text-moon-mist tabular-nums">
            {hasRows ? selectedText(rows) : ""}
          </p>
          {hasRows && (
            <div className="flex gap-2">
              <OutlineButton
                onClick={() => {
                  onClear();
                  // The button goes with the selection, so the keyboard would start at the top again.
                  bar.current?.focus({ preventScroll: true });
                }}>
                Clear
              </OutlineButton>
              <Button
                type="button"
                variant="ghost"
                className="h-11 bg-frost-wash text-white shadow-hairline hover:bg-accent md:h-9"
                onClick={onAdd}>
                Add to Trip...
              </Button>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

/** What adding rows to a trip asks for. */
export type AddToTripActions = {
  /** What the dialog shows for the selected rows. It changes nothing. */
  loadRowsForTrip: (ids: readonly string[]) => Promise<RowsForTripResult>;
  addRowsToTrip: AddRowsToTrip;
};

/** The bar for the selected rows, and the dialog it opens. */
export function AddToTrip({
  selected,
  actions,
  onClear,
  onAdded,
}: {
  selected: readonly TransactionLine[];
  actions: AddToTripActions;
  onClear: () => void;
  /** Called with what the page can say and the rows that were in the dialog, once it saved. */
  onAdded: (notice: string, rows: readonly TransactionLine[]) => void;
}) {
  const { open, openFor, close } = useRowsForTrip(actions.loadRowsForTrip);
  const bar = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);
  const hasRows = selected.length > 0;

  // The dialog gives the keyboard back to the button that opened it. That button goes when
  // another tab split the last selected row, before the dialog closes or just after it, so
  // the bar takes the keyboard, as after Clear. A notice that has it by then keeps it.
  useEffect(() => {
    if (open !== null || !wasOpen.current) return;
    if (!hasRows) wasOpen.current = false;
    if (document.activeElement === document.body) bar.current?.focus({ preventScroll: true });
  }, [open, hasRows]);

  function openDialog() {
    wasOpen.current = true;
    // In Safari a click on the button leaves the keyboard with the bar around it. The dialog
    // would give it back there, away from the notice that says what was added.
    if (document.activeElement === bar.current) bar.current?.blur();
    openFor(selected);
  }

  return (
    <>
      <SelectionBar
        rows={selected.length}
        bar={bar}
        onClear={onClear}
        onAdd={openDialog}
      />
      {open !== null && (
        <AddToTripDialog
          open={open}
          addRows={actions.addRowsToTrip}
          onClose={close}
          onAdded={(notice) => {
            close();
            onAdded(notice, open.lines);
          }}
        />
      )}
    </>
  );
}
