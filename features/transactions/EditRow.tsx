"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import { CircleAlert, X } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { glassField, NativeSelect } from "@/components/ui/native-select";
import { FieldError } from "@/components/ui/notice";
import { ChoosePaymentDialog } from "@/features/reimbursements/ChoosePayment";
import { usePaymentsToChoose } from "@/features/reimbursements/usePaymentsToChoose";
import { SplitRowDialog } from "@/features/splits/SplitRow";
import type { RowTripsRead } from "@/features/trips/rowTrip";
import { cn } from "@/lib/utils";
import { CheckField } from "./CheckField";
import { LinkedRows } from "./LinkedRows";
import {
  droppedLinks,
  linksShown,
  rowWarning,
  splitNote,
  typeChoices,
  withFormType,
  type RowForm,
  type RowWarning,
} from "./rowEditForm";
import { LABEL_LIMIT } from "./rowEdits";
import { RowTripFields } from "./RowTripFields";
import { rowTripView } from "./rowTripView";
import { SplitSection } from "./SplitSection";
import type {
  TransactionLine,
  TransactionsScreenData,
} from "./transactionsScreenData";
import { useEditRow, type EditRowEvents } from "./useEditRow";

const LABEL = "text-caption text-moon-mist";

function BankFact({
  name,
  className,
  children,
}: {
  name: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="text-caption font-medium text-muted-foreground">{name}</dt>
      <dd className="mt-0.5 text-foreground [overflow-wrap:anywhere]">
        {children}
      </dd>
    </div>
  );
}

function BankFacts({ line }: { line: TransactionLine }) {
  return (
    <dl className="grid grid-cols-2 gap-3 rounded-xl bg-frost-wash px-4 py-3 text-body-sm shadow-hairline">
      <BankFact name="Bank Text" className="col-span-2">
        <span className="font-eyebrow">{line.bankText ?? line.title}</span>
      </BankFact>
      <BankFact name="Amount">
        <span className="tabular-nums">{line.amount}</span>
        {line.original !== null && (
          <span className="text-caption text-muted-foreground tabular-nums">
            {` ${line.original}`}
          </span>
        )}
      </BankFact>
      <BankFact name="Date">{line.date}</BankFact>
      <BankFact name="Account">{line.account}</BankFact>
      <BankFact name="Purpose">{line.purpose ?? "-"}</BankFact>
      <BankFact name="Bank Type">{line.bankType ?? "-"}</BankFact>
      <BankFact name="Bank Category">{line.bankCategory ?? "-"}</BankFact>
    </dl>
  );
}

/** Always rendered, so a screen reader announces the warning when it appears. */
function Warning({ text }: { text: RowWarning | null }) {
  return (
    <div role="status" className="empty:absolute">
      {text !== null && (
        <p className="flex items-start gap-2.5 rounded-xl bg-frost-wash px-4 py-3 text-body-sm text-moon-mist shadow-hairline">
          <CircleAlert
            className="mt-0.5 size-4 shrink-0"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <span>
            {text.before}
            {text.amount !== null && (
              <span className="whitespace-nowrap">{text.amount}</span>
            )}
            {text.after}
          </span>
        </p>
      )}
    </div>
  );
}

export function EditRowFields({
  line,
  form,
  categories,
  trips,
  fieldId,
  saving,
  unsaved,
  onChange,
  onChoose,
  onSplit,
  onLeave,
}: {
  line: TransactionLine;
  form: RowForm;
  categories: TransactionsScreenData["categories"];
  /** The trips to choose from and the row's own, once they're read. */
  trips: RowTripsRead;
  fieldId: string;
  saving: boolean;
  /** The owner changed something here that isn't saved. */
  unsaved: boolean;
  onChange: (form: RowForm) => void;
  /** Called to choose which payments the row pays back. */
  onChoose: () => void;
  /** Called to divide the row into parts, or to change the ones it has. */
  onSplit: () => void;
  /** Called as the owner goes to a linked row's month. */
  onLeave: () => void;
}) {
  return (
    <>
      <BankFacts line={line} />

      <div className="space-y-1.5">
        <Label htmlFor={`${fieldId}-label`} className={LABEL}>
          Label
        </Label>
        <Input
          id={`${fieldId}-label`}
          className={glassField}
          maxLength={LABEL_LIMIT}
          placeholder="Corner Market"
          autoComplete="off"
          value={form.label}
          aria-describedby={`${fieldId}-label-hint`}
          onChange={(event) => onChange({ ...form, label: event.target.value })}
        />
        <p
          id={`${fieldId}-label-hint`}
          className="text-caption text-muted-foreground">
          Shows first on this row. The bank text stays under it.
        </p>
      </div>

      {line.type === "split" ? (
        <p className="rounded-xl bg-frost-wash px-4 py-3 text-body-sm text-moon-mist shadow-hairline">
          {splitNote(line)}
        </p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor={`${fieldId}-type`} className={LABEL}>
              Type
            </Label>
            <NativeSelect
              id={`${fieldId}-type`}
              value={form.type}
              onChange={(event) =>
                onChange(
                  withFormType(form, event.target.value as RowForm["type"], line),
                )
              }>
              <option value="">No Type</option>
              {typeChoices(line, form).map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </NativeSelect>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={`${fieldId}-category`} className={LABEL}>
              Category
            </Label>
            <NativeSelect
              id={`${fieldId}-category`}
              value={form.categoryId}
              disabled={form.type !== "spending"}
              onChange={(event) =>
                onChange({ ...form, categoryId: event.target.value })
              }>
              <option value="">No Category</option>
              {categories.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>
      )}
      {line.type !== "split" && (
        <RowTripFields
          view={rowTripView(trips, form)}
          fieldId={fieldId}
          onChange={(trip) => onChange({ ...form, trip })}
        />
      )}

      <SplitSection
        line={line}
        unsaved={unsaved}
        hintId={`${fieldId}-split-hint`}
        onSplit={onSplit}
      />

      <Warning text={rowWarning(line, form)} />

      <LinkedRows
        links={linksShown(line, form)}
        choosing={{
          onChoose,
          unsaved: form.payments !== undefined,
          hidden: form.hidden,
          dropped: droppedLinks(line, form),
        }}
        saving={saving}
        onLeave={onLeave}
      />

      <CheckField
        id={`${fieldId}-hidden`}
        label="Hide this row from totals"
        checked={form.hidden}
        onChange={(hidden) => onChange({ ...form, hidden })}
      />
    </>
  );
}

type EditRowProps = EditRowEvents & {
  line: TransactionLine;
  categories: TransactionsScreenData["categories"];
  /** Called instead of `onClose` as the owner goes to a linked row's month. */
  onLeave?: () => void;
  /** Called with what the page can say, once the row was split or its split removed. */
  onSplit?: (notice: string) => void;
};

function EditRowHeading({ onClose }: { onClose: () => void }) {
  return (
    <div className="flex items-center gap-2">
      <IconButton label="Close" icon={X} className="-ml-2 md:hidden" onClick={onClose} />
      <DialogTitle>Edit Row</DialogTitle>
    </div>
  );
}

/**
 * The dialog stays open, saving, until the server answers, so closing it still
 * means the row is stored. The list behind can show the edit as it's sent; a
 * failed save drops that, and the list shows what's stored.
 */
export function EditRowForm({
  line,
  categories,
  hasLeft,
  onClose,
  onLeave = onClose,
  onSaved,
  onSaving,
  onSplit,
}: EditRowProps) {
  const { form, setForm, trips, unsaved, saveError, saving, save } = useEditRow(line, {
    hasLeft,
    onClose,
    onSaved,
    onSaving,
  });
  const choosing = usePaymentsToChoose();
  const [splitting, setSplitting] = useState(false);
  const fieldId = useId();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    save();
  }

  return (
    <>
      <form onSubmit={handleSubmit}>
        <DialogFields saving={saving}>
          <EditRowHeading onClose={onClose} />

          <EditRowFields
            line={line}
            form={form}
            categories={categories}
            trips={trips}
            fieldId={fieldId}
            saving={saving}
            unsaved={unsaved}
            onChange={setForm}
            onChoose={() => choosing.openFor(line.id)}
            onSplit={() => setSplitting(true)}
            onLeave={onLeave}
          />

          <FieldError message={saveError} />

          <DialogFooter className="max-md:flex-col-reverse">
            <OutlineButton className="max-md:w-full" onClick={onClose}>
              Cancel
            </OutlineButton>
            <Button
              type="submit"
              className="h-11 max-md:w-full md:h-9">
              {saving ? "Saving..." : "Save Row"}
            </Button>
          </DialogFooter>
        </DialogFields>
      </form>
      {/* Outside the form, or a save in either of these would send Edit Row's. */}
      <SplitRowDialog
        line={splitting ? line : null}
        categories={categories}
        onClose={() => setSplitting(false)}
        onDone={(notice) => {
          onSplit?.(notice);
          onClose();
        }}
      />
      <ChoosePaymentDialog
        open={choosing.open}
        start={form.payments?.choice}
        submitText="Done"
        hidden={form.hidden}
        onClose={choosing.close}
        onChoose={(payments) => {
          setForm({ ...form, payments });
          choosing.close();
        }}
      />
    </>
  );
}

export function EditRowDialog({
  line,
  categories,
  hasLeft,
  onClose,
  onLeave,
  onSaved,
  onSaving,
  onSplit,
}: Omit<EditRowProps, "line"> & { line: TransactionLine | null }) {
  return (
    <Dialog
      open={line !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}>
      <DialogContent
        aria-describedby={undefined}
        className={fullOnPhone}>
        {line !== null && (
          <EditRowForm
            key={line.id}
            line={line}
            categories={categories}
            hasLeft={hasLeft}
            onClose={onClose}
            onLeave={onLeave}
            onSaved={onSaved}
            onSaving={onSaving}
            onSplit={onSplit}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
