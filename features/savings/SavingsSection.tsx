import { useState } from "react";
import { CircleAlert } from "lucide-react";
import { OutlineButton } from "@/components/ui/action-buttons";
import { Notice, useNotice, type NoticeMessage } from "@/components/ui/notice";
import {
  CorrectBalanceDialog,
  DeleteBalanceDialog,
  EnterBalanceDialog,
  type BalanceActions,
} from "./BalanceDialogs";
import { EnteredBalances, type EntryActions } from "./EnteredBalances";
import type { DayBalance } from "./savingsChanges";
import type { SavingsAccountLine, SavingsEntryLine, SavingsSectionData } from "./savingsLines";

/** What a dialog is about, by ID. */
type Question = { accountId: string } & (
  | { about: "new" }
  | { about: "correction"; entryId: string; balance: DayBalance }
  | { about: "delete"; entryId: string }
);

/** The same with what the list holds for it. */
type Asked = { account: SavingsAccountLine } & (
  | { about: "new" }
  | { about: "correction"; entry: SavingsEntryLine; balance: DayBalance }
  | { about: "delete"; entry: SavingsEntryLine }
);

/**
 * Looks a question's account and entry up in the list as it is now, so no dialog
 * asks about an old one. Null once either is gone, such as after a change in
 * another tab.
 */
function askedAbout(question: Question, accounts: readonly SavingsAccountLine[]): Asked | null {
  const account = accounts.find(({ id }) => id === question.accountId);
  if (account === undefined) return null;
  if (question.about === "new") return { about: "new", account };
  const entry = account.entries.find(({ id }) => id === question.entryId);
  if (entry === undefined) return null;
  return question.about === "delete"
    ? { about: "delete", account, entry }
    : { about: "correction", account, entry, balance: question.balance };
}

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
    <li className="grid gap-x-6 gap-y-2.5 p-4 md:gap-y-3 md:px-6 md:py-5 @2xl:grid-cols-[minmax(0,1fr)_240px_auto] @2xl:items-start">
      <div className="min-w-0">
        <h3 className="text-body-sm font-medium text-ice-highlight [overflow-wrap:anywhere]">
          {account.name}
        </h3>
        <p className="mt-0.5 text-caption text-muted-foreground">{account.detail}</p>
      </div>
      <Balance balance={account.balance} />
      <OutlineButton
        aria-label={`Enter Balance for ${account.name}`}
        className="md:justify-self-start"
        onClick={onEnter}>
        Enter Balance
      </OutlineButton>
      {account.entries.length > 0 && <EnteredBalances account={account} actions={actions} />}
    </li>
  );
}

/** The question that's open, what was last deleted, and what the section says about either. */
function useQuestion(listed: readonly SavingsAccountLine[]) {
  const { message, show, region } = useNotice();
  const [question, setQuestion] = useState<Question | null>(null);
  const [refused, setRefused] = useState<NoticeMessage | null>(null);
  const [deletedId, setDeletedId] = useState<string | null>(null);

  // Gone as its dialog closes, before the list catches up. The dialog would give
  // the keyboard back to its bin, which is about to go, and lose it.
  const accounts = listed.map((account) => ({
    ...account,
    entries: account.entries.filter(({ id }) => id !== deletedId),
  }));
  const asked = question && askedAbout(question, accounts);
  // Or it would open again by itself, if what it's about came back.
  if (question !== null && asked === null) setQuestion(null);

  function ask(next: Question | null) {
    show(null);
    setRefused(null);
    setQuestion(next);
  }

  return {
    accounts,
    asked,
    refusal: refused?.text ?? null,
    region,
    // A refusal whose dialog went with its entry would never be seen there.
    message: message ?? (asked === null ? refused : null),
    ask,
    refuse: (text: string | null) => setRefused(text === null ? null : { tone: "error", text }),
    finish(done: string) {
      if (question?.about === "delete") setDeletedId(question.entryId);
      ask(null);
      show({ tone: "done", text: done });
    },
  };
}

/** The accounts, what can be done with each, and what the last change did. */
function SavingsAccounts({
  listed,
  actions,
}: {
  listed: readonly SavingsAccountLine[];
  actions: BalanceActions;
}) {
  const { accounts, asked, refusal, region, message, ask, refuse, finish } = useQuestion(listed);
  const [editingId, setEditingId] = useState<string | null>(null);

  const shared = {
    actions,
    refusal,
    onRefused: refuse,
    onClose: () => ask(null),
    onDone(text: string) {
      if (asked?.about === "correction") setEditingId(null);
      finish(text);
    },
  };

  return (
    <>
      <div className={message === null ? "contents" : "md:px-6 md:pb-5"}>
        <Notice message={message} region={region} />
      </div>
      {accounts.length > 0 && (
        <ul className="@container divide-y divide-border rounded-2xl bg-card shadow-glass md:rounded-none md:border-t md:border-border md:bg-transparent md:shadow-none">
          {accounts.map((account) => (
            <AccountRow
              key={account.id}
              account={account}
              onEnter={() => ask({ about: "new", accountId: account.id })}
              actions={{
                editingId,
                edit(entryId) {
                  ask(null);
                  setEditingId(entryId);
                },
                correct: ({ id }, balance) =>
                  ask({ about: "correction", accountId: account.id, entryId: id, balance }),
                remove: ({ id }) =>
                  ask({ about: "delete", accountId: account.id, entryId: id }),
              }}
            />
          ))}
        </ul>
      )}
      {asked?.about === "new" && <EnterBalanceDialog {...shared} account={asked.account} />}
      {asked?.about === "correction" && <CorrectBalanceDialog {...shared} {...asked} />}
      {asked?.about === "delete" && <DeleteBalanceDialog {...shared} {...asked} />}
    </>
  );
}

/**
 * What each savings account holds today, where the figure is from, and what the
 * owner entered. The heading sits in the card on a desktop and above it on a phone.
 */
export function SavingsSection({
  savings,
  actions,
}: {
  /** Null when it couldn't be read, so it never claims there are no accounts. */
  savings: SavingsSectionData | null;
  actions: BalanceActions;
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
      {/* There without a list too, so what a change did is still said when the list can't be read after it. */}
      <SavingsAccounts listed={savings?.accounts ?? []} actions={actions} />
    </section>
  );
}
