import type { Metadata } from "next";
import { cookies } from "next/headers";
import { kindOptions } from "@/features/accounts/accountKinds";
import {
  LAST_ACCOUNT_COOKIE,
  readAccountParams,
} from "@/features/accounts/accountParams";
import { AccountScreen } from "@/features/accounts/AccountScreen";
import { loadAccountScreen } from "@/features/accounts/loadAccountScreen";
import { requireSession } from "@/features/auth/requireSession";
import { currentCountries } from "@/features/settings/currentCountries";

// The bare /accounts shows the account in a cookie the picker sets, which the
// browser's cache of screens can't see. Links in the app name the account
// instead (accountsHref), so a kept copy is the account its address names, and
// this screen is kept for 60 seconds like the rest.

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export const metadata: Metadata = { title: "Accounts" };

export default async function AccountsPage({ searchParams }: PageProps) {
  await requireSession();

  const today = new Date().toISOString().slice(0, 10);
  const lastAccount = (await cookies()).get(LAST_ACCOUNT_COOKIE)?.value;
  const { accountId, period } = readAccountParams(
    await searchParams,
    lastAccount,
    today,
  );

  // The countries setting is read alongside the screen's reads, not before them.
  const countries = currentCountries();
  const screen = await loadAccountScreen(accountId, period, today, countries);

  return <AccountScreen screen={screen} kinds={kindOptions(await countries)} />;
}
