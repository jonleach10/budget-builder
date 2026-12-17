import type { SupabaseClient } from "@supabase/supabase-js";
import { serverClient } from "@/features/auth/requireSession";
import {
  orNull,
  readAccounts,
  readCategories,
  readPairingAccounts,
} from "@/features/budget/loadScreens";
import { readStoredTransactions } from "@/features/import/storedTransactions";
import type { Countries } from "@/features/settings/countries";
import { withShownAccounts } from "@/features/settings/shownCountries";
import { buildReviewInbox, type ReviewInbox, type ReviewSource } from "./reviewInbox";

/**
 * Reads every stored row, because review isn't bound to a month and past
 * categories learn from all of them. With US Only, German accounts and their
 * rows are left out, so the inbox, its rule offers and a rule's sort never see
 * or change them. Throws if any read fails.
 */
export async function readReviewSource(
  client: SupabaseClient,
  thisMonth: string,
  countries: Countries | null,
): Promise<ReviewSource> {
  const [rows, accounts, pairingAccounts, categories] = await Promise.all([
    readStoredTransactions(client),
    readAccounts(client),
    readPairingAccounts(client),
    readCategories(client),
  ]);
  return withShownAccounts(
    { rows, accounts, pairingAccounts, categories, thisMonth },
    countries,
  );
}

export async function loadReviewInbox(
  thisMonth: string,
  countries: Countries | null,
): Promise<ReviewInbox | null> {
  return orNull(async () =>
    buildReviewInbox(
      await readReviewSource(await serverClient(), thisMonth, countries),
    ),
  );
}
