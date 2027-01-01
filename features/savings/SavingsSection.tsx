import { CircleAlert } from "lucide-react";
import type {
  SavingsAccountLine,
  SavingsEntryLine,
  SavingsSectionData,
} from "./savingsLines";

/** On a phone the amount is under the date. The third column is for the entry's own actions. */
function EntryRow({ entry }: { entry: SavingsEntryLine }) {
  return (
    <li className="grid min-h-12 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-3 py-2 text-body-sm md:grid-cols-[160px_140px_minmax(0,1fr)] md:px-4 md:py-1">
      <span className="text-foreground">{entry.dateText}</span>
      <span className="col-start-1 text-foreground tabular-nums md:col-start-auto md:text-right">
        {entry.amountText}
      </span>
    </li>
  );
}

function Entries({ account }: { account: SavingsAccountLine }) {
  return (
    <div className="overflow-hidden rounded-xl bg-frost-wash shadow-hairline md:col-span-full">
      <h4 className="border-b border-border px-4 py-2 text-caption font-medium text-muted-foreground">
        Balances You Entered
      </h4>
      <ul
        aria-label={`Balances entered for ${account.name}`}
        className="divide-y divide-border">
        {account.entries.map((entry) => (
          <EntryRow key={entry.id} entry={entry} />
        ))}
      </ul>
    </div>
  );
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

/** The third column on a desktop is for the account's own action, which a phone puts under the balance. */
function AccountRow({ account }: { account: SavingsAccountLine }) {
  return (
    <li className="grid gap-x-6 gap-y-2.5 p-4 md:grid-cols-[minmax(0,1fr)_240px_auto] md:items-start md:gap-y-3 md:px-6 md:py-5">
      <div className="min-w-0">
        <h3 className="text-body-sm font-medium text-ice-highlight [overflow-wrap:anywhere]">
          {account.name}
        </h3>
        <p className="mt-0.5 text-caption text-muted-foreground">{account.detail}</p>
      </div>
      <Balance balance={account.balance} />
      {account.entries.length > 0 && <Entries account={account} />}
    </li>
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
        <ul className="divide-y divide-border rounded-2xl bg-card shadow-glass md:rounded-none md:border-t md:border-border md:bg-transparent md:shadow-none">
          {savings.accounts.map((account) => (
            <AccountRow key={account.id} account={account} />
          ))}
        </ul>
      )}
    </section>
  );
}
