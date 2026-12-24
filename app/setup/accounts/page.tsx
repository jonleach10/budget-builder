import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { kindOptions } from "@/features/accounts/accountKinds";
import { loadAccounts } from "@/features/accounts/accountStore";
import { SetupAccountsScreen } from "@/features/accounts/SetupAccountsScreen";
import { requireSession, serverClient } from "@/features/auth/requireSession";
import { SETUP_PATH } from "@/features/settings/countries";
import { currentCountries } from "@/features/settings/currentCountries";
import { shownAccounts } from "@/features/settings/shownCountries";

export const metadata: Metadata = { title: "Add Your Accounts" };

/** First run, after the countries: the accounts and their types follow that choice. */
export default async function Page() {
  await requireSession();
  const countries = await currentCountries();
  if (countries === null) redirect(SETUP_PATH);
  const accounts = await loadAccounts(await serverClient());

  return (
    <SetupAccountsScreen
      accounts={accounts === null ? null : shownAccounts(accounts, countries)}
      kinds={kindOptions(countries)}
    />
  );
}
