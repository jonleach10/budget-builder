import { useId, type FormEvent, type ReactNode } from "react";
import { ArrowRight, Info, Trash2 } from "lucide-react";
import { DangerButton, OutlineButton } from "@/components/ui/action-buttons";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFields,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { FieldError } from "@/components/ui/notice";
import { useSave } from "@/hooks/use-save";
import type { ActionResult } from "@/lib/actionResult";
import { cn } from "@/lib/utils";
import { BalanceFields } from "./BalanceFields";
import { checkBalance, ownersToday } from "./balanceInput";
import type { DayBalance, NewBalance, ShownEntry } from "./savingsChanges";
import type { SavingsAccountLine, SavingsEntryLine } from "./savingsLines";
import {
  balanceText,
  changedText,
  deletedText,
  deleteText,
  replacesText,
  savedText,
} from "./savingsTexts";
import { useTypedBalance } from "./useTypedBalance";

/** What the dialogs ask for. The page says who answers. */
export type BalanceActions = {
  enter: (entered: NewBalance) => Promise<ActionResult>;
  correct: (shown: ShownEntry, balance: DayBalance) => Promise<ActionResult>;
  remove: (shown: ShownEntry) => Promise<ActionResult>;
};

/** Each is mounted only while it's open. */
type DialogProps = {
  account: SavingsAccountLine;
  actions: BalanceActions;
  /** Why the last try was refused. The section holds it, because what the dialog is about can be gone by then. */
  refusal: string | null;
  onRefused: (text: string | null) => void;
  onClose: () => void;
  /** Gets what the section can say. */
  onDone: (text: string) => void;
};

/** On a phone the buttons share the row. */
const BUTTON_ROW = "flex-wrap [&>*]:flex-1 md:[&>*]:flex-none";

const shownEntry = ({ id, on, amount }: SavingsEntryLine): ShownEntry => ({
  id,
  on,
  amountMinor: amount.minor,
});

function BalanceDialog({
  title,
  description,
  onClose,
  children,
}: {
  title: string;
  description: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}>
      <DialogContent>
        <div className="space-y-1">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="text-caption text-muted-foreground">
            {description}
          </DialogDescription>
        </div>
        {children}
      </DialogContent>
    </Dialog>
  );
}

/** Replaces the balance of a day that has one, once the dialog has said so. */
export function EnterBalanceDialog({
  account,
  actions,
  refusal,
  onRefused,
  onClose,
  onDone,
}: DialogProps) {
  const { name, currency, entries } = account;
  const { typed, errors, setErrors, change } = useTypedBalance(() => ({
    date: ownersToday(),
    amount: "",
  }));
  const { saving, run } = useSave();
  const id = useId();
  const replaced = entries.find(({ on }) => on === typed.date);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onRefused(null);
    const today = ownersToday();
    const check = checkBalance(typed, { currency, today });
    setErrors(check.ok ? {} : check.errors);
    if (!check.ok) return;
    const { balance } = check;
    const replaces = replaced === undefined ? null : shownEntry(replaced);
    const now = balanceText(balance, currency, today);
    const done =
      replaces === null
        ? savedText(now)
        : changedText(name, balanceText(replaces, currency, today), now);
    run(
      () => actions.enter({ accountId: account.id, balance, replaces }),
      (result) => (result.ok ? onDone(done) : onRefused(result.message)),
    );
  }

  return (
    <BalanceDialog
      title="Enter Balance"
      description="The balance at the end of the day you pick. Budget Builder works out the other month-ends from it."
      onClose={onClose}>
      <form noValidate onSubmit={handleSubmit}>
        <DialogFields saving={saving}>
          <p className="flex items-center justify-between gap-3 rounded-md bg-frost-wash px-3.5 py-2.5 text-body-sm shadow-hairline">
            <span className="min-w-0 text-foreground [overflow-wrap:anywhere]">{name}</span>
            <span className="text-caption text-muted-foreground">{currency}</span>
          </p>
          <BalanceFields
            id={id}
            currency={currency}
            typed={typed}
            errors={errors}
            onChange={change}
            className="md:grid-cols-2"
          />
          <p className="text-caption text-muted-foreground">
            Import the latest statement first, or earlier month-ends can be wrong. A balance for
            today counts as the one at the end of the day.
          </p>
          <div role="status" className="empty:absolute">
            {replaced !== undefined && (
              <p className="flex items-start gap-2 text-caption text-foreground">
                <Info className="size-3.5 shrink-0 text-signal-blue" aria-hidden="true" />
                <span>{replacesText(replaced)}</span>
              </p>
            )}
          </div>
          <FieldError message={refusal} />
          <DialogFooter className={BUTTON_ROW}>
            <OutlineButton onClick={onClose}>Cancel</OutlineButton>
            <Button type="submit" className="h-11 md:h-9">
              {saving ? "Saving..." : replaced === undefined ? "Save Balance" : "Replace Balance"}
            </Button>
          </DialogFooter>
        </DialogFields>
      </form>
    </BalanceDialog>
  );
}

/** One value before and after. A value that stays the same isn't brighter. */
function Change({ label, old, now }: { label: string; old: string; now: string }) {
  return (
    <tr>
      <th scope="row" className="py-1 pr-3 text-left text-caption font-medium text-moon-mist">
        {label}
      </th>
      <td className="py-1 pr-3 text-muted-foreground tabular-nums">{old}</td>
      <td className="py-1 pr-3 text-muted-foreground">
        <ArrowRight className="size-3.5" aria-hidden="true" />
      </td>
      <td
        className={cn(
          "py-1 tabular-nums",
          old === now ? "text-muted-foreground" : "font-medium text-ice-highlight",
        )}>
        {now}
      </td>
    </tr>
  );
}

/** What both confirmations share: they send one change of an entry. */
function useEntryChange({ onRefused, onDone }: Pick<DialogProps, "onRefused" | "onDone">) {
  const { saving, run } = useSave();
  function send(action: () => Promise<ActionResult>, done: string) {
    onRefused(null);
    run(action, (result) => (result.ok ? onDone(done) : onRefused(result.message)));
  }
  return { saving, send };
}

/** Shows an entry's old and new values before the new ones are saved. */
export function CorrectBalanceDialog({
  account: { name, currency },
  entry,
  balance,
  actions,
  refusal,
  onRefused,
  onClose,
  onDone,
}: DialogProps & { entry: SavingsEntryLine; balance: DayBalance }) {
  const { saving, send } = useEntryChange({ onRefused, onDone });
  const shown = shownEntry(entry);
  // Both by the device's own day, so a day that stays the same reads the same.
  const today = ownersToday();
  const old = balanceText(shown, currency, today);
  const now = balanceText(balance, currency, today);
  return (
    <BalanceDialog
      title="Correct Balance"
      description={`Check the change for ${name}. Every month-end worked out from this entry changes too.`}
      onClose={onClose}>
      <DialogFields saving={saving}>
        <div className="rounded-xl bg-frost-wash px-4 py-3 shadow-hairline">
          <table className="w-full text-body-sm">
            <caption className="sr-only">The balance before and after</caption>
            <thead className="text-left text-caption text-moon-mist">
              <tr>
                <td />
                <th scope="col" className="py-1 font-medium">
                  Old
                </th>
                <td />
                <th scope="col" className="py-1 font-medium">
                  New
                </th>
              </tr>
            </thead>
            <tbody>
              <Change label="Date" old={old.dateText} now={now.dateText} />
              <Change label="Amount" old={old.amountText} now={now.amountText} />
            </tbody>
          </table>
        </div>
        <FieldError message={refusal} />
        <DialogFooter className={BUTTON_ROW}>
          <OutlineButton onClick={onClose}>Cancel</OutlineButton>
          <Button
            type="button"
            className="h-11 md:h-9"
            onClick={() =>
              send(() => actions.correct(shown, balance), changedText(name, old, now))
            }>
            {saving ? "Saving..." : "Save Correction"}
          </Button>
        </DialogFooter>
      </DialogFields>
    </BalanceDialog>
  );
}

/** Says which balance goes and what takes over, before it's deleted. */
export function DeleteBalanceDialog({
  account,
  entry,
  actions,
  refusal,
  onRefused,
  onClose,
  onDone,
}: DialogProps & { entry: SavingsEntryLine }) {
  const { saving, send } = useEntryChange({ onRefused, onDone });
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}>
      <DialogContent role="alertdialog">
        <DialogTitle>Delete Balance</DialogTitle>
        <DialogDescription>{deleteText(account, entry)}</DialogDescription>
        <DialogFields saving={saving}>
          <FieldError message={refusal} />
          <DialogFooter className={BUTTON_ROW}>
            <OutlineButton onClick={onClose}>Cancel</OutlineButton>
            <DangerButton
              onClick={() =>
                send(() => actions.remove(shownEntry(entry)), deletedText(entry))
              }>
              <Trash2 strokeWidth={1.5} aria-hidden="true" />
              {saving ? "Deleting..." : "Delete Balance"}
            </DangerButton>
          </DialogFooter>
        </DialogFields>
      </DialogContent>
    </Dialog>
  );
}
