"use client";

import { useId, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { DangerButton, IconButton, OutlineButton } from "@/components/ui/action-buttons";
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
import { currencyFor } from "@/features/budget/budget";
import type { TransactionLine } from "@/features/transactions/transactionsScreenData";
import { cn } from "@/lib/utils";
import { RemoveSplitDialog } from "./RemoveSplitDialog";
import { viewSplitForm } from "./splitForm";
import { LeftToSplit, OfferedParts, PartButtons, PartList } from "./SplitRowParts";
import { billsText, splitRemovedNotice } from "./splitTexts";
import { controlIds, useSplitRow } from "./useSplitRow";

const CAPTION = "text-caption text-muted-foreground";

/** The bank row being split, as the list shows it. */
function RowPanel({ line }: { line: TransactionLine }) {
  const { currency } = line.charge.amount;
  return (
    <div className="flex flex-col gap-1.5 rounded-xl bg-frost-wash px-4 py-3 text-body-sm shadow-hairline">
      <div className="flex justify-between gap-3">
        <div className="min-w-0 [overflow-wrap:anywhere]">
          <div className="font-eyebrow text-foreground">{line.title}</div>
          {line.bankText !== null && <div className={CAPTION}>{line.bankText}</div>}
          <div className={CAPTION}>{`${line.date} · ${line.account}`}</div>
        </div>
        <div className="shrink-0 text-right text-foreground tabular-nums">
          {line.amount}
          {line.original !== null && <div className={CAPTION}>{line.original}</div>}
        </div>
      </div>
      {currency !== currencyFor("US") && (
        <p className={CAPTION}>
          {`Enter each part in ${currency}. Its dollars follow from the rate saved with this row.`}
        </p>
      )}
    </div>
  );
}

function RemoveButton({ onClick }: { onClick: () => void }) {
  return (
    <DangerButton className="max-md:w-full md:mr-auto" onClick={onClick}>
      Remove Split...
    </DangerButton>
  );
}

type SplitRowProps = {
  categories: readonly { id: string; name: string }[];
  onClose: () => void;
  /** Called with what the page can say, once the split is saved or removed. */
  onDone: (notice: string) => void;
};

/**
 * Divides one bank row into parts. The parts the shop's earlier bills suggest come
 * in after it has opened, and the form can be used meanwhile. It can only be saved
 * once nothing is left to split.
 */
export function SplitRowForm({
  line,
  categories,
  onClose,
  onDone,
}: SplitRowProps & { line: TransactionLine }) {
  const formId = useId();
  const [removing, setRemoving] = useState(false);
  const { form, change, bills, shown, saving, saveError, save } = useSplitRow(line, {
    formId,
    categoryIds: categories.map(({ id }) => id),
    onSaved: onDone,
  });
  const ids = controlIds(formId);
  const view = viewSplitForm(form);
  const hintId = `${formId}-hint`;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    save();
  }

  return (
    <>
      <form onSubmit={handleSubmit}>
        <DialogFields saving={saving}>
          <div className="flex items-center gap-2">
            <IconButton label="Close" icon={X} className="-ml-2 md:hidden" onClick={onClose} />
            <DialogTitle>{shown === null ? "Split Row" : "Edit Split"}</DialogTitle>
          </div>
          <RowPanel line={line} />
          <LeftToSplit form={form} view={view} />
          <p role="status" className="text-caption text-moon-mist empty:absolute">
            {billsText(form, bills)}
          </p>
          <PartList
            form={form}
            view={view}
            categories={categories}
            ids={ids}
            namesId={`${formId}-names`}
            change={change}
          />
          <OfferedParts form={form} view={view} change={change} />
          <PartButtons view={view} ids={ids} startsHere={shown === null} change={change} />
          <p id={hintId} role="status" className={cn(CAPTION, "min-h-4")}>
            {view.hint}
          </p>
          <FieldError message={saveError} />

          <DialogFooter className="max-md:flex-col-reverse">
            {shown !== null && <RemoveButton onClick={() => setRemoving(true)} />}
            <OutlineButton
              data-first-focus={shown !== null || undefined}
              className="max-md:w-full"
              onClick={onClose}>
              Cancel
            </OutlineButton>
            <Button
              id={ids.save}
              type="submit"
              className="h-11 max-md:w-full md:h-9"
              aria-describedby={hintId}
              disabled={view.hint !== null}>
              {saving ? "Saving..." : "Save Split"}
            </Button>
          </DialogFooter>
        </DialogFields>
      </form>
      {shown !== null && (
        <RemoveSplitDialog
          open={removing}
          rowId={line.id}
          shown={shown}
          trips={form.trips}
          onClose={() => setRemoving(false)}
          onRemoved={() => onDone(splitRemovedNotice(line.date))}
        />
      )}
    </>
  );
}

export function SplitRowDialog({
  line,
  ...props
}: SplitRowProps & { line: TransactionLine | null }) {
  return (
    <Dialog
      open={line !== null}
      onOpenChange={(open) => {
        if (!open) props.onClose();
      }}>
      <DialogContent aria-describedby={undefined} className={cn(fullOnPhone, "max-w-[680px]")}>
        {line !== null && <SplitRowForm key={line.id} line={line} {...props} />}
      </DialogContent>
    </Dialog>
  );
}
