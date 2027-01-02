import { useId, type FormEvent } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { IconButton, OutlineButton } from "@/components/ui/action-buttons";
import { Button } from "@/components/ui/button";
import { formatPlainAmount } from "@/lib/money";
import { BalanceFields } from "./BalanceFields";
import { checkBalance, ownersToday } from "./balanceInput";
import type { DayBalance } from "./savingsChanges";
import type { SavingsAccountLine, SavingsEntryLine } from "./savingsLines";
import { takenText } from "./savingsTexts";
import { useTypedBalance } from "./useTypedBalance";

export type EntryActions = {
  /** The entry whose fields are open, one at a time. */
  editingId: string | null;
  edit: (entryId: string | null) => void;
  /** Asks before it saves. */
  correct: (entry: SavingsEntryLine, balance: DayBalance) => void;
  remove: (entry: SavingsEntryLine) => void;
};

type RowProps = {
  account: SavingsAccountLine;
  entry: SavingsEntryLine;
  actions: EntryActions;
};

/** Where there's little room the amount is under the date. On a phone Edit is a pencil. */
function EntryRow({ entry, actions }: Omit<RowProps, "account">) {
  const { dateText, amountText } = entry;
  const label = `Edit the ${dateText} balance`;
  return (
    <li className="grid min-h-12 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-3 py-2 text-body-sm md:px-4 md:py-1 @lg:grid-cols-[160px_140px_minmax(0,1fr)]">
      <span className="text-foreground">{dateText}</span>
      <span className="col-start-1 text-foreground tabular-nums @lg:col-start-auto @lg:text-right">
        {amountText}
      </span>
      <div className="col-start-2 row-span-2 row-start-1 flex items-center gap-0.5 @lg:col-start-auto @lg:row-span-1 @lg:justify-self-end">
        <IconButton
          label={label}
          icon={Pencil}
          className="md:hidden"
          onClick={() => actions.edit(entry.id)}
        />
        <OutlineButton
          aria-label={label}
          className="max-md:hidden"
          onClick={() => actions.edit(entry.id)}>
          Edit
        </OutlineButton>
        <IconButton
          label={`Delete the ${dateText} balance`}
          icon={Trash2}
          onClick={() => actions.remove(entry)}
        />
      </div>
    </li>
  );
}

/** The entry's day and amount as fields, in its row's place. Save asks before anything is stored. */
function EditedRow({ account, entry, actions }: RowProps) {
  const { currency, entries } = account;
  const { typed, errors, setErrors, change } = useTypedBalance(() => ({
    date: entry.on,
    amount: formatPlainAmount(entry.amount),
  }));
  const id = useId();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const check = checkBalance(typed, { currency, today: ownersToday() });
    if (!check.ok) {
      setErrors(check.errors);
      return;
    }
    const { balance } = check;
    const taken = entries.find((other) => other.id !== entry.id && other.on === balance.on);
    setErrors(taken === undefined ? {} : { date: takenText(taken) });
    if (taken !== undefined) return;
    if (balance.on === entry.on && balance.amountMinor === entry.amount.minor) actions.edit(null);
    else actions.correct(entry, balance);
  }

  return (
    <li className="px-3 py-3 md:px-4">
      <form
        noValidate
        aria-label={`Edit the ${entry.dateText} balance`}
        onSubmit={handleSubmit}
        className="flex flex-col gap-3 @xl:flex-row @xl:items-end @xl:justify-between">
        <BalanceFields
          id={id}
          currency={currency}
          typed={typed}
          errors={errors}
          onChange={change}
          focusDate
          className="md:grid-cols-[160px_140px]"
        />
        <div className="flex gap-2 max-md:[&>*]:flex-1">
          <OutlineButton onClick={() => actions.edit(null)}>Cancel</OutlineButton>
          <Button
            type="submit"
            variant="ghost"
            className="h-11 bg-frost-wash text-white shadow-hairline md:h-9">
            Save
          </Button>
        </div>
      </form>
    </li>
  );
}

/** What the owner entered for one account, newest first. */
export function EnteredBalances({
  account,
  actions,
}: {
  account: SavingsAccountLine;
  actions: EntryActions;
}) {
  return (
    <div className="@container overflow-hidden rounded-xl bg-frost-wash shadow-hairline md:col-span-full">
      <h4 className="border-b border-border px-4 py-2 text-caption font-medium text-muted-foreground">
        Balances You Entered
      </h4>
      <ul
        aria-label={`Balances entered for ${account.name}`}
        className="divide-y divide-border">
        {account.entries.map((entry) =>
          entry.id === actions.editingId ? (
            <EditedRow key={entry.id} account={account} entry={entry} actions={actions} />
          ) : (
            <EntryRow key={entry.id} entry={entry} actions={actions} />
          ),
        )}
      </ul>
    </div>
  );
}
