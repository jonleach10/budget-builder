import { isAuthRetryableFetchError, type SupabaseClient } from "@supabase/supabase-js";
import type { Reporter } from "@/features/monitoring/reporter";
import { LOGGED_OUT_BACKUP } from "@/lib/loggedOut";
import { makeBackup, type BackupResult } from "./makeBackup";

/** Logged out for sure, such as from another tab, and not a login service that can't be reached. */
async function hasNoSession(client: SupabaseClient): Promise<boolean> {
  const { data, error } = await client.auth.getSession();
  return data.session === null && !isAuthRetryableFetchError(error);
}

/**
 * Makes a backup with the tab's own Supabase client, and leaves the login
 * session as it was on a page that never made one.
 *
 * Making that client starts a timer that renews the session for as long as the
 * tab is open, and again each time the tab is shown. App pages have no such
 * client, so their session is renewed only when a page is requested. However the
 * backup ends, `stopAutoRefresh` ends the timer and stops listening for the tab.
 * A later backup still works, because each read renews a session that has run
 * out before it's sent.
 */
export async function makeBackupInTab(
  client: SupabaseClient,
  madeAt: Date,
  report: Reporter,
): Promise<BackupResult> {
  try {
    if (await hasNoSession(client)) return LOGGED_OUT_BACKUP;
    return await makeBackup(client, madeAt, report);
  } finally {
    // The timer starts as the client does, so one still starting would outlive the stop.
    await client.auth.initialize();
    await client.auth.stopAutoRefresh();
  }
}
