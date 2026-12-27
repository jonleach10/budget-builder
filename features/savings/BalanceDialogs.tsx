import { useId, useState, type FormEvent, type ReactNode } from "react";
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
import { correctBalanceAction, deleteBalanceAction, enterBalanceAction } from "./actions";
import { BalanceFields, type TypedBalance } from "./BalanceFields";
import { checkBalance, ownersToday, type BalanceErrors } from "./balanceInput";
import type { DayBalance, ShownEntry } from "./savingsChanges";
import type { SavingsAccountLine, SavingsEntryLine } from "./savingsLines";
import {
  balanceText,
  correctedText,
  deletedText,
  deleteText,
  replacesText,
  savedText,
} from "./savingsTexts";

/** Each is mounted only while it's open. `onDone` gets what the section can say. */
type DialogProps = {
  account: SavingsAccountLine;
  onClose: () => void;
  onDone: (text: string) => void;
};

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
export function EnterBalanceDialog({ account, onClose, onDone }: DialogProps) {
  const { currency, entries } = account;
  const [typed, setTyped] = useState<TypedBalance>(() => ({ date: ownersToday(), amount: "" }));
  const [errors, setErrors] = useState<BalanceErrors>({});
  const [refusal, setRefusal] = useState<string | null>(null);
  const { saving, run } = useSave();
  const id = useId();
  const replaced = entries.find(({ on }) => on === typed.date);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRefusal(null);
    const today = ownersToday();
    const check = checkBalance(typed, { currency, today });
    setErrors(check.ok ? {} : check.errors);
    if (!check.ok) return;
    const { balance } = check;
    const replaces = replaced === undefined ? null : shownEntry(replaced);
    run(
      () => enterBalanceAction({ accountId: account.id, balance, replaces }),
      (result) => {
        if (result.ok) onDone(savedText(balanceText(balance, currency, today)));
        else setRefusal(result.message);
      },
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
            <span className="min-w-0 text-foreground [overflow-wrap:anywhere]">{account.name}</span>
            <span className="text-caption text-muted-foreground">{currency}</span>
          </p>
          <BalanceFields
            id={id}
            currency={currency}
            typed={typed}
            errors={errors}
            onChange={setTyped}
            className="md:grid-cols-2"
          />
          <div role="status" className="empty:absolute">
            {replaced !== undefined && (
              <p className="flex items-start gap-2 text-caption text-foreground">
                <Info className="size-3.5 shrink-0 text-signal-blue" aria-hidden="true" />
                <span>{replacesText(replaced)}</span>
              </p>
            )}
          </div>
          <FieldError message={refusal} />
          <DialogFooter>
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

/** What both confirmations share: they send one change of an entry, and say why it was refused. */
function useEntryChange(onDone: (text: string) => void) {
  const [refusal, setRefusal] = useState<string | null>(null);
  const { saving, run } = useSave();
  function send(action: () => Promise<ActionResult>, done: string) {
    setRefusal(null);
    run(action, (result) => {
      if (result.ok) onDone(done);
      else setRefusal(result.message);
    });
  }
  return { refusal, saving, send };
}

/** Shows an entry's old and new values before the new ones are saved. */
export function CorrectBalanceDialog({
  account: { name, currency },
  entry,
  balance,
  onClose,
  onDone,
}: DialogProps & { entry: SavingsEntryLine; balance: DayBalance }) {
  const { refusal, saving, send } = useEntryChange(onDone);
  const now = balanceText(balance, currency, ownersToday());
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
              <Change label="Date" old={entry.dateText} now={now.dateText} />
              <Change label="Amount" old={entry.amountText} now={now.amountText} />
            </tbody>
          </table>
        </div>
        <FieldError message={refusal} />
        <DialogFooter>
          <OutlineButton onClick={onClose}>Cancel</OutlineButton>
          <Button
            type="button"
            className="h-11 md:h-9"
            onClick={() =>
              send(
                () => correctBalanceAction(shownEntry(entry), balance),
                correctedText(name, entry, now),
              )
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
  onClose,
  onDone,
}: DialogProps & { entry: SavingsEntryLine }) {
  const { refusal, saving, send } = useEntryChange(onDone);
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
          <DialogFooter>
            <OutlineButton onClick={onClose}>Cancel</OutlineButton>
            <DangerButton
              onClick={() =>
                send(() => deleteBalanceAction(shownEntry(entry)), deletedText(entry))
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
