"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import { X } from "lucide-react";
import { IconButton, OutlineButton } from "@/components/ui/action-buttons";
import { Badge } from "@/components/ui/badge";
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
import { glassField } from "@/components/ui/native-select";
import { FieldError } from "@/components/ui/notice";
import { currencyFor } from "@/features/budget/budget";
import { useSettledError } from "@/hooks/use-settled-error";
import { cn } from "@/lib/utils";
import { formatMoney } from "@/lib/money";
import {
  chosenPayments,
  handBack,
  listedPayments,
  tripSelectedText,
  withPayment,
  withTripPayments,
  type ChosenPart,
  type ChosenPayments,
  type HandedBack,
  type PaymentChoice,
  type PaymentsToChoose,
  type PaymentToChoose,
  type TripPayments,
} from "./choosePayments";
import { droppedLinksText } from "./linkTexts";
import { SelectTripPayments } from "./SelectTripPayments";
import type { OpenPayments } from "./usePaymentsToChoose";

const CAPTION = "text-caption text-muted-foreground";

function ReimbursementPanel({
  reimbursement: { title, bankText, detail, shown },
}: {
  reimbursement: PaymentsToChoose["reimbursement"];
}) {
  return (
    <div className="flex justify-between gap-3 rounded-xl bg-frost-wash px-4 py-3 text-body-sm shadow-hairline">
      <div className="min-w-0 [overflow-wrap:anywhere]">
        <div className="font-eyebrow text-foreground">{title}</div>
        {bankText !== null && <div className={CAPTION}>{bankText}</div>}
        <div className={CAPTION}>{detail}</div>
      </div>
      <div className="shrink-0 text-right text-foreground tabular-nums">
        {shown.amount}
        {shown.original !== null && <div className={CAPTION}>{shown.original}</div>}
      </div>
    </div>
  );
}

const NOT_SHOWN = "A payment that isn't shown";
const NAME_NOT_SHOWN = "a payment that isn't shown";

/** What a payment's checkbox is labelled with: its name, and what's left of it. */
function PaymentText({ payment: { shown, room, old } }: { payment: PaymentToChoose }) {
  if (shown === null) return <span className="text-foreground">{NOT_SHOWN}</span>;
  return (
    <>
      <span className="min-w-0 [overflow-wrap:anywhere]">
        <span className="block text-foreground">{shown.title}</span>
        {shown.bankText !== null && <span className={cn("block", CAPTION)}>{shown.bankText}</span>}
        <span className={cn("block", CAPTION)}>{shown.detail}</span>
      </span>
      <span className="col-start-2 tabular-nums md:col-start-3 md:text-right">
        <span className="text-foreground">{shown.amount}</span>
        {shown.original !== null && (
          <span className={cn("ml-2 md:ml-0 md:block", CAPTION)}>{shown.original}</span>
        )}
        <span className={cn("block", CAPTION)}>
          {`${formatMoney(room)} left to pay back`}
          {old && ". Over 90 days before"}
        </span>
      </span>
    </>
  );
}

function PartField({
  part: { payment, text, edited, error: problem, counts },
  currency,
  over,
  onType,
}: {
  part: ChosenPart;
  currency: string;
  /** The parts add up to too much, which the message under the list explains. */
  over: boolean;
  onType: (text: string) => void;
}) {
  const fieldId = useId();
  const { error, typing } = useSettledError(problem);
  const { shown, room } = payment;
  // Amounts show dollars first, so only a part of dollars for dollars needs no currency.
  const inDollars = currency === currencyFor("US") && room.currency === currency;
  // The name goes with it for a screen reader, because every payment has a Part.
  const name = shown === null ? NAME_NOT_SHOWN : `${shown.title}, ${shown.detail}`;
  return (
    <div className="mt-1 pl-7">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Label htmlFor={fieldId} className="text-caption text-moon-mist">
          {inDollars ? "Part" : `Part in ${currency}`}
          <span className="sr-only">{` for ${name}`}</span>
        </Label>
        <Input
          id={fieldId}
          inputMode="decimal"
          autoComplete="off"
          className={cn(glassField, "w-28 text-right tabular-nums")}
          value={text}
          aria-invalid={error !== null || (over && edited) || undefined}
          aria-describedby={`${fieldId}-counts ${fieldId}-error`}
          onChange={(event) => onType(event.target.value)}
          {...typing}
        />
        {edited && <Badge quiet>Edited</Badge>}
        <span id={`${fieldId}-counts`} className="text-caption text-moon-mist tabular-nums">
          {counts}
        </span>
      </div>
      <FieldError id={`${fieldId}-error`} message={error} />
    </div>
  );
}

function PaymentItem({
  payment,
  selected,
  onSelect,
  children,
}: {
  payment: PaymentToChoose;
  selected: boolean;
  onSelect: (on: boolean) => void;
  /** Its part, once it's selected. */
  children: ReactNode;
}) {
  return (
    <li className={cn("rounded-lg px-2 py-2.5", selected && "bg-frost-wash")}>
      <label className="grid min-h-11 cursor-pointer grid-cols-[18px_minmax(0,1fr)] items-start gap-x-2.5 gap-y-1 md:min-h-0 md:grid-cols-[18px_minmax(0,1fr)_auto]">
        <input
          type="checkbox"
          checked={selected}
          onChange={(event) => onSelect(event.target.checked)}
          className="mt-0.5 size-[18px] accent-primary outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
        />
        <PaymentText payment={payment} />
      </label>
      {children}
    </li>
  );
}

function Totals({
  amount,
  chosen: { linked, leftOver },
  hidden,
}: {
  amount: string;
  chosen: ChosenPayments;
  hidden: boolean;
}) {
  return (
    <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-body-sm text-moon-mist tabular-nums">
      <dt>Reimbursement</dt>
      <dd className="text-right">{amount}</dd>
      <dt>Linked</dt>
      <dd className="text-right">{formatMoney(linked)}</dd>
      {leftOver !== null && (
        <>
          <dt className="border-t border-border pt-1.5 font-medium text-ice-highlight">
            {leftOver.minor === 0 || hidden ? "Left over" : "Left over, counted as income"}
          </dt>
          <dd className="border-t border-border pt-1.5 text-right font-medium text-ice-highlight">
            {formatMoney(leftOver)}
          </dd>
        </>
      )}
    </dl>
  );
}

/** Says how several parts were worked out, and how amounts convert. */
function PartNotes({ parts, currency }: { parts: readonly ChosenPart[]; currency: string }) {
  const edited = parts.filter((part) => part.edited).length;
  const converts = parts.some(({ payment }) => payment.room.currency !== currency);
  return (
    <>
      {parts.length > 1 && edited < parts.length && (
        <p className={CAPTION}>
          {edited === 0
            ? "Shared in proportion to what's left of each payment."
            : "Edited parts stay as they are. The other payments share what's left."}
        </p>
      )}
      {converts && (
        <p className={CAPTION}>
          Each row converts at the rate saved with it, so nothing moves when rates do.
        </p>
      )}
    </>
  );
}

function SearchField({ value, onSearch }: { value: string; onSearch: (text: string) => void }) {
  return (
    <Input
      type="search"
      aria-label="Search all payments"
      placeholder="Search all payments"
      autoComplete="off"
      className={cn(glassField, "shrink-0")}
      value={value}
      onChange={(event) => onSearch(event.target.value)}
      onKeyDown={(event) => {
        // Enter would save the payments, not search.
        if (event.key === "Enter") event.preventDefault();
      }}
    />
  );
}

function PaymentPicker({
  payments: data,
  choice,
  chosen,
  hidden,
  onChange,
}: {
  payments: PaymentsToChoose;
  choice: PaymentChoice;
  chosen: ChosenPayments;
  hidden: boolean;
  onChange: (choice: PaymentChoice) => void;
}) {
  const [search, setSearch] = useState("");
  // The trip whose payments were just selected, until something else changes.
  const [trip, setTrip] = useState<TripPayments | null>(null);
  const change = (next: PaymentChoice) => {
    setTrip(null);
    onChange(next);
  };
  const { amount } = data.reimbursement;
  const { listed, caption } = listedPayments(data, choice.selected, search, hidden);
  const partOf = new Map(chosen.parts.map((part) => [part.payment.id, part]));

  return (
    <>
      <ReimbursementPanel reimbursement={data.reimbursement} />
      <SearchField
        value={search}
        onSearch={(text) => {
          setTrip(null);
          setSearch(text);
        }}
      />
      <SelectTripPayments
        trips={data.trips}
        onSelect={(selected) => {
          onChange(withTripPayments(choice, selected));
          setTrip(selected);
        }}
      />
      <p role="status" className={cn(CAPTION, "[overflow-wrap:anywhere]")}>
        {trip === null ? caption : tripSelectedText(trip)}
      </p>
      {listed.length > 0 && (
        <ul aria-label="Payments" className="-mx-2 flex flex-col gap-1 text-body-sm">
          {listed.map((payment) => {
            const { id } = payment;
            const part = partOf.get(id);
            return (
              <PaymentItem
                key={id}
                payment={payment}
                selected={part !== undefined}
                onSelect={(on) => change(withPayment(choice, id, on))}>
                {part !== undefined && (
                  <PartField
                    part={part}
                    currency={amount.currency}
                    over={chosen.over !== null}
                    onType={(text) => change({ ...choice, typed: { ...choice.typed, [id]: text } })}
                  />
                )}
              </PaymentItem>
            );
          })}
        </ul>
      )}
      {chosen.parts.some(({ edited }) => edited) && (
        <OutlineButton
          className="self-start md:h-8 md:px-3"
          onClick={() => change({ ...choice, typed: {} })}>
          Reset Parts
        </OutlineButton>
      )}
      <PartNotes parts={chosen.parts} currency={amount.currency} />
      <Totals amount={formatMoney(amount)} chosen={chosen} hidden={hidden} />
      <FieldError message={chosen.over} />
    </>
  );
}

type ChoosePaymentProps = {
  /** What it opens with, when it's not the stored payments. */
  start?: PaymentChoice;
  /** "Done" hands the payments to Edit Row. "Save Payments" stores them. */
  submitText: "Done" | "Save Payments";
  /** The reimbursement is or will be hidden, so nothing of it counts as income. */
  hidden?: boolean;
  saving?: boolean;
  saveError?: string | null;
  onClose: () => void;
  onChoose: (payments: HandedBack) => void;
};

export function ChoosePaymentForm({
  open: { payments, error },
  start,
  submitText,
  hidden = false,
  saving = false,
  saveError = null,
  onClose,
  onChoose,
}: ChoosePaymentProps & { open: OpenPayments }) {
  // Null until the owner changes something, so it opens with what the read gives.
  const [changed, setChanged] = useState<PaymentChoice | null>(start ?? null);
  const choice = changed ?? payments?.start ?? null;
  const back = payments === null || choice === null ? null : handBack(payments, choice);
  // For Done too: Edit Row's own count is as old as its page, and this one is fresh.
  const dropped = droppedLinksText(payments?.unfit ?? 0);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (back !== null) onChoose(back);
  }

  return (
    <form onSubmit={handleSubmit}>
      <DialogFields saving={saving}>
        <div className="flex items-center gap-2">
          <IconButton label="Close" icon={X} className="-ml-2 md:hidden" onClick={onClose} />
          <DialogTitle>Choose Payment</DialogTitle>
        </div>

        {payments === null || choice === null ? (
          <p role="status" className="text-body-sm text-moon-mist empty:hidden">
            {error === null && "Loading payments..."}
          </p>
        ) : (
          <PaymentPicker
            payments={payments}
            choice={choice}
            chosen={chosenPayments(payments, choice)}
            hidden={hidden}
            onChange={setChanged}
          />
        )}
        {dropped !== null && <p className="text-caption text-moon-mist">{dropped}</p>}
        <FieldError message={saveError ?? error} />

        <DialogFooter className="max-md:flex-col-reverse">
          <OutlineButton className="max-md:w-full" onClick={onClose}>
            Cancel
          </OutlineButton>
          <Button type="submit" className="h-11 max-md:w-full md:h-9" disabled={back === null}>
            {saving ? "Saving..." : submitText}
          </Button>
        </DialogFooter>
      </DialogFields>
    </form>
  );
}

/**
 * Chooses the payments a reimbursement pays back, and each one's part. It never
 * links by itself: a suggestion is only listed. It stores nothing: what's chosen
 * goes to `onChoose`.
 */
export function ChoosePaymentDialog({
  open,
  ...props
}: ChoosePaymentProps & { open: OpenPayments | null }) {
  return (
    <Dialog
      open={open !== null}
      onOpenChange={(isOpen) => {
        if (!isOpen) props.onClose();
      }}>
      <DialogContent aria-describedby={undefined} className={fullOnPhone}>
        {open !== null && <ChoosePaymentForm key={open.id} open={open} {...props} />}
      </DialogContent>
    </Dialog>
  );
}
