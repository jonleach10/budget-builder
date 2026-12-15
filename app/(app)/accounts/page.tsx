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
// browser's cache of screens can't see, so this screen is always read fresh.
export const unstable_dynamicStaleTime = 0;

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function AccountsPage({ searchParams }: PageProps) {
  await requireSession();

  const today = new Date().toISOString().slice(0, 10);
  const lastAccount = (await cookies()).get(LAST_ACCOUNT_COOKIE)?.value;
  const { accountId, period } = readAccountParams(
    await searchParams,
    lastAccount,
    today,
  );

  const countries = await currentCountries();

  return (
    <AccountScreen
      screen={await loadAccountScreen(accountId, period, today, countries)}
      kinds={kindOptions(countries)}
    />
  );
}
