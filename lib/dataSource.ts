import type { SupabaseClient } from "@supabase/supabase-js";
import type { Reporter } from "@/features/monitoring/reporter";

/**
 * Where a screen's reads go, and who hears about the ones that fail. The app's pages
 * read as the logged-in user. The demo reads made-up rows in the browser.
 */
export type DataSource = {
  /** Called as the reads start, never before, because signing a client in can fail too. */
  connect: () => Promise<SupabaseClient>;
  report: Reporter;
};
