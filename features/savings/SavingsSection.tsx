import { useState } from "react";
import { CircleAlert } from "lucide-react";
import { OutlineButton } from "@/components/ui/action-buttons";
import { Notice, useNotice } from "@/components/ui/notice";
import { CorrectBalanceDialog, DeleteBalanceDialog, EnterBalanceDialog } from "./BalanceDialogs";
import { EnteredBalances, type EntryActions } from "./EnteredBalances";
import type { DayBalance } from "./savingsChanges";
import type { SavingsAccountLine, SavingsSectionData } from "./savingsLines";

/** The dialog that's open. It looks its account and entry up each time, so it never asks about an old one. */
type Asking = { accountId: string } & (
  | { about: "new" }
  | { about: "correction"; entryId: string; balance: DayBalance }
  | { about: "delete"; entryId: string }
);

function Balance({ balance }: Pick<SavingsAccountLine, "balance">) {
  return (
    <div>
      {balance === null ? (
        <p className="text-body-sm font-medium text-muted-foreground">No balance yet</p>
      ) : (
        <p className="text-subheading font-medium text-moon-mist tabular-nums">{balance.value}</p>
      )}
      <p className="mt-0.5 text-caption text-muted-foreground">
        {balance === null
          ? "Enter the balance from your banking app for any recent date."
          : balance.source}
      </p>
    </div>
  );
}

function AccountRow({
  account,
  actions,
  onEnter,
}: {
  account: SavingsAccountLine;
  actions: EntryActions;
  onEnter: () => void;
}) {
  return (
    <li className="grid gap-x-6 gap-y-2.5 p-4 md:grid-cols-[minmax(0,1fr)_240px_auto] md:items-start md:gap-y-3 md:px-6 md:py-5">
      <div className="min-w-0">
        <h3 className="text-body-sm font-medium text-ice-highlight [overflow-wrap:anywhere]">
          {account.name}
        </h3>
        <p className="mt-0.5 text-caption text-muted-foreground">{account.detail}</p>
      </div>
      <Balance balance={account.balance} />
      <OutlineButton aria-label={`Enter Balance for ${account.name}`} onClick={onEnter}>
        Enter Balance
      </OutlineButton>
      {account.entries.length > 0 && <EnteredBalances account={account} actions={actions} />}
    </li>
  );
}

function AskingDialog({
  asking,
  accounts,
  onClose,
  onDone,
}: {
  asking: Asking;
  accounts: readonly SavingsAccountLine[];
  onClose: () => void;
  onDone: (text: string) => void;
}) {
  const account = accounts.find(({ id }) => id === asking.accountId);
  if (account === undefined) return null;
  const shared = { account, onClose, onDone };
  if (asking.about === "new") return <EnterBalanceDialog {...shared} />;

  const entry = account.entries.find(({ id }) => id === asking.entryId);
  if (entry === undefined) return null;
  return asking.about === "delete" ? (
    <DeleteBalanceDialog {...shared} entry={entry} />
  ) : (
    <CorrectBalanceDialog {...shared} entry={entry} balance={asking.balance} />
  );
}

/** The accounts, what can be done with each, and what the last change did. */
function SavingsAccounts({ accounts }: { accounts: readonly SavingsAccountLine[] }) {
  const { message, show, region } = useNotice();
  const [asking, setAsking] = useState<Asking | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  function ask(next: Asking) {
    show(null);
    setAsking(next);
  }
  function edit(entryId: string | null) {
    show(null);
    setEditingId(entryId);
  }

  return (
    <>
      <div className={message === null ? "contents" : "md:px-6 md:pb-5"}>
        <Notice message={message} region={region} />
      </div>
      <ul className="divide-y divide-border rounded-2xl bg-card shadow-glass md:rounded-none md:border-t md:border-border md:bg-transparent md:shadow-none">
        {accounts.map((account) => (
          <AccountRow
            key={account.id}
            account={account}
            onEnter={() => ask({ about: "new", accountId: account.id })}
            actions={{
              editingId,
              edit,
              correct: (entry, balance) =>
                ask({
                  about: "correction",
                  accountId: account.id,
                  entryId: entry.id,
                  balance,
                }),
              remove: (entry) =>
                ask({ about: "delete", accountId: account.id, entryId: entry.id }),
            }}
          />
        ))}
      </ul>
      {asking !== null && (
        <AskingDialog
          asking={asking}
          accounts={accounts}
          onClose={() => setAsking(null)}
          onDone={(text) => {
            if (asking.about === "correction") setEditingId(null);
            setAsking(null);
            show({ tone: "done", text });
          }}
        />
      )}
    </>
  );
}

/**
 * What each savings account holds today, where the figure is from, and what the
 * owner entered. The heading sits in the card on a desktop and above it on a phone.
 */
export function SavingsSection({
  savings,
}: {
  /** Null when it couldn't be read, so it never claims there are no accounts. */
  savings: SavingsSectionData | null;
}) {
  return (
    <section
      aria-label="Savings Balances"
      className="flex flex-col gap-3 md:gap-0 md:overflow-hidden md:rounded-2xl md:bg-card md:shadow-glass">
      <div className="space-y-0.5 md:px-6 md:py-5">
        <h2 className="text-body font-medium text-ice-highlight">Savings Balances</h2>
        {savings === null ? (
          <p className="flex items-start gap-2.5 text-body-sm text-ember-glow">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>The savings balances can&apos;t be loaded. Reload the page to try again.</span>
          </p>
        ) : (
          <p className="text-caption text-muted-foreground md:max-w-[640px]">{savings.hint}</p>
        )}
      </div>
      {savings !== null && savings.accounts.length > 0 && (
        <SavingsAccounts accounts={savings.accounts} />
      )}
    </section>
  );
}
