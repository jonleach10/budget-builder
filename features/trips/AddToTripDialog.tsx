"use client";

import { useId, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { IconButton, OutlineButton } from "@/components/ui/action-buttons";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFields,
  DialogFooter,
  DialogTitle,
  fullOnPhone,
} from "@/components/ui/dialog";
import { FieldError } from "@/components/ui/notice";
import { AmountWithOriginal, InfoNotice } from "@/features/budget/ScreenParts";
import { RowTripFields } from "@/features/transactions/RowTripFields";
import type { TransactionLine } from "@/features/transactions/transactionsScreenData";
import { useSave } from "@/hooks/use-save";
import { addedText, addRowsTitle } from "./bulkTripTexts";
import { bulkTripView, type BulkTripView } from "./bulkTripView";
import type { AddRowsResult, RowInTrip } from "./bulkTrip";
import type { RowTrip } from "./rowTrip";
import { STILL_IN_BUDGET } from "./tripTexts";
import type { OpenRowsForTrip } from "./useRowsForTrip";

const CAPTION = "text-caption text-muted-foreground";

function SelectedRows({
  lines,
  notes,
}: {
  lines: readonly TransactionLine[];
  notes: BulkTripView["rowNotes"];
}) {
  return (
    <ul aria-label="Selected rows" className="divide-y divide-border text-body-sm">
      {lines.map((line) => {
        const note = notes.get(line.id);
        return (
          <li key={line.id} className="flex items-start justify-between gap-3 py-2">
            <div className="min-w-0 [overflow-wrap:anywhere]">
              <div className="text-foreground">{line.title}</div>
              <div className={CAPTION}>{`${line.date} · ${line.account}`}</div>
              {note !== undefined && <div className="text-caption text-moon-mist">{note}</div>}
            </div>
            <div className="shrink-0 text-right">
              <AmountWithOriginal line={line} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function CountedTotal({ total }: { total: NonNullable<BulkTripView["total"]> }) {
  return (
    <div className="space-y-1.5">
      <dl className="flex justify-between gap-3 border-t border-border pt-2 text-body-sm font-medium text-ice-highlight">
        <dt>Counted in the trip</dt>
        <dd className="tabular-nums">{total.counted}</dd>
      </dl>
      {total.notCounted !== null && <p className={CAPTION}>{total.notCounted}</p>}
    </div>
  );
}

export type AddRowsToTrip = (
  rows: readonly RowInTrip[],
  trip: RowTrip,
) => Promise<AddRowsResult>;

type AddToTripProps = {
  addRows: AddRowsToTrip;
  onClose: () => void;
  /** Called with what the page can say. */
  onAdded: (notice: string) => void;
};

export function AddToTripForm({
  open: { lines, read, error },
  addRows,
  onClose,
  onAdded,
}: AddToTripProps & { open: OpenRowsForTrip }) {
  const [chosen, setChosen] = useState<RowTrip | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const { saving, run } = useSave();
  const fieldId = useId();
  const view = bulkTripView(
    lines.map(({ id }) => id),
    read,
    chosen,
  );

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trip = read?.choices.find(({ id }) => id === chosen?.tripId);
    if (read === null || chosen === null || trip === undefined) return;
    const category = trip.categories.find(({ id }) => id === chosen.tripCategoryId);
    setSaveError(null);
    run(
      () => addRows(read.rows, chosen),
      (result) => {
        if (result.ok) onAdded(addedText(result, trip.name, category?.name));
        else setSaveError(result.message);
      },
    );
  }

  return (
    <form onSubmit={handleSubmit}>
      <DialogFields saving={saving}>
        <div className="flex items-center gap-2">
          <IconButton label="Close" icon={X} className="-ml-2 md:hidden" onClick={onClose} />
          <DialogTitle>{addRowsTitle(lines.length)}</DialogTitle>
        </div>

        {error === null && (
          <RowTripFields view={view.fields} fieldId={fieldId} onChange={setChosen} />
        )}
        <div role="status" className="flex flex-col gap-2 empty:hidden">
          {view.notes.map((note) => (
            <InfoNotice key={note} text={note} />
          ))}
        </div>
        <SelectedRows lines={lines} notes={view.rowNotes} />
        {view.total !== null && <CountedTotal total={view.total} />}
        <p className={CAPTION}>{STILL_IN_BUDGET}</p>
        <FieldError message={saveError ?? error} />

        <DialogFooter className="max-md:flex-col-reverse">
          <OutlineButton className="max-md:w-full" onClick={onClose}>
            Cancel
          </OutlineButton>
          <Button type="submit" className="h-11 max-md:w-full md:h-9" disabled={!view.canAdd}>
            {saving ? "Saving..." : "Add to Trip"}
          </Button>
        </DialogFooter>
      </DialogFields>
    </form>
  );
}

/** Puts the selected rows in one trip, or moves them there. Mount it only while it's open. */
export function AddToTripDialog(props: AddToTripProps & { open: OpenRowsForTrip }) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) props.onClose();
      }}>
      <DialogContent aria-describedby={undefined} className={fullOnPhone}>
        <AddToTripForm {...props} />
      </DialogContent>
    </Dialog>
  );
}
