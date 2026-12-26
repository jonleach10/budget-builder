import type { SupabaseClient } from "@supabase/supabase-js";
import { HOME_PATH } from "@/features/auth/routeFor";
import type { Reporter } from "@/features/monitoring/reporter";
import { DatabaseError } from "@/lib/databaseError";

/**
 * Which countries an owner budgets in. "us-only" hides Germany, EUR and the
 * Combined view everywhere; "us-and-germany" is the app as it was built.
 */
export const COUNTRIES = ["us-only", "us-and-germany"] as const;
export type Countries = (typeof COUNTRIES)[number];

export const SETUP_PATH = "/setup";

export function isCountries(value: unknown): value is Countries {
  return (COUNTRIES as readonly unknown[]).includes(value);
}

/**
 * Where a fully signed-in owner has to go instead, or null if they can stay.
 * Until they choose their countries the setup page is the only page, and once
 * they have, it sends them home.
 */
export function setupRedirect(
  countries: Countries | null,
  onSetupPage: boolean,
): string | null {
  if (countries === null) return onSetupPage ? null : SETUP_PATH;
  return onSetupPage ? HOME_PATH : null;
}

/**
 * Null means the owner hasn't chosen, including when they have no settings row
 * yet. A failed read throws rather than guessing, so the setup page never shows
 * to an owner who has already chosen.
 */
export async function readCountries(
  client: SupabaseClient,
): Promise<Countries | null> {
  const { data, error } = await client
    .from("settings")
    .select("countries")
    .maybeSingle();
  // Not a ReadRowsError: the screens turn that class into "can't be shown", and
  // without the owner's countries there's no screen to show.
  if (error) throw new DatabaseError("read-settings");
  const value: unknown = data?.countries ?? null;
  return isCountries(value) ? value : null;
}

/** Creates the settings row if it's missing. Row-level security fills user_id. */
export async function saveCountries(
  client: SupabaseClient,
  countries: Countries,
  report: Reporter,
): Promise<"done" | "failed"> {
  const { error } = await client
    .from("settings")
    .upsert({ countries }, { onConflict: "user_id" });
  if (error) {
    report(new DatabaseError("save-countries"));
    return "failed";
  }
  return "done";
}
