"use client";

import { useOptimistic, useState } from "react";
import Link from "next/link";
import { Landmark } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { HOME_PATH } from "@/features/auth/routeFor";
import { cn } from "@/lib/utils";
import { kindDetails, kindOf, type KindOption } from "./accountKinds";
import type { AccountRow } from "./accountChanges";
import { AddAccountForm } from "./AddAccountForm";
import { withAddedAccount, type ShownAccount } from "./optimisticAccounts";

/** Such as "Chase Checking · Ending 1111". */
function accountLine(account: AccountRow): string {
  return `${kindDetails(kindOf(account)).label} · Ending ${account.last_four}`;
}

function AddedAccounts({ accounts }: { accounts: readonly ShownAccount[] }) {
  if (accounts.length === 0) {
    return (
      <p className="text-body-sm text-muted-foreground">No accounts added yet.</p>
    );
  }
  return (
    <ul
      aria-label="Your accounts"
      className="divide-y divide-border rounded-xl bg-frost-wash text-body-sm shadow-hairline">
      {accounts.map((account) => (
        <li
          key={account.id}
          aria-busy={account.pending}
          className={cn(
            "flex items-start gap-3 px-4 py-3",
            account.pending && "opacity-60",
          )}>
          <Landmark
            className="mt-0.5 size-4 shrink-0 text-muted-foreground"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <p className="font-medium text-foreground [overflow-wrap:anywhere]">
              {account.name}
            </p>
            <p className="text-caption text-muted-foreground tabular-nums">
              {accountLine(account)}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}

/**
 * The first-run step after choosing countries: add each account to import from,
 * then continue to Overview. Accounts can be added later on Accounts too.
 * `accounts` is null when they couldn't be read.
 */
export function SetupAccountsScreen({
  accounts,
  kinds,
}: {
  accounts: readonly AccountRow[] | null;
  kinds: readonly KindOption[];
}) {
  const [added, setAdded] = useState<string | null>(null);
  // The added account joins the list as Add Account sends it; the notice and
  // Continue still wait for the server, and a refused one leaves the list.
  const [shown, showAdding] = useOptimistic(accounts ?? [], withAddedAccount);

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <h1 className="font-display text-heading-sm font-medium text-ice-highlight">
          Add Your Accounts
        </h1>
        <CardDescription>
          Add each bank account you&apos;ll import statements from. You can add more
          later on Accounts.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {accounts === null ? (
          <Notice
            message={{
              tone: "error",
              text: "Your accounts can't be loaded. Reload the page to try again.",
            }}
          />
        ) : (
          <>
            <Notice message={added === null ? null : { tone: "done", text: added }} />
            <AddedAccounts accounts={shown} />
          </>
        )}
        <AddAccountForm
          kinds={kinds}
          onAdded={({ notice }) => setAdded(notice)}
          onAdding={accounts === null ? undefined : showAdding}
          className="border-t border-border pt-6"
        />
        <Button
          asChild
          variant="ghost"
          className="h-11 w-full text-foreground shadow-hairline md:h-9">
          {/* Not fetched ahead: the Overview passes the app's setup check, whose
              answer can change as accounts are added here. */}
          <Link href={HOME_PATH} prefetch={false}>
            {accounts !== null && accounts.length > 0 ? "Continue" : "Skip for Now"}
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}
