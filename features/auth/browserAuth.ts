import { createBrowserClient } from "@supabase/ssr";
import { reportInBrowser } from "@/features/monitoring/reportInBrowser";
import { authErrorMessage, ownerCanFix } from "./authErrorMessage";
import { LoginError } from "./loginError";
import type { AuthResult, MfaClient } from "./mfa";
import { supabaseEnv } from "./supabaseEnv";

/** Reads as the signed-in session, so row-level security applies. */
export function browserClient() {
  const { url, key } = supabaseEnv();
  return createBrowserClient(url, key);
}

export function browserMfa(): MfaClient {
  return browserClient().auth.mfa;
}

export async function signIn(
  email: string,
  password: string,
): Promise<AuthResult> {
  const { error } = await browserClient().auth.signInWithPassword({
    email,
    password,
  });
  if (!error) return { ok: true };
  if (!ownerCanFix(error)) reportInBrowser(new LoginError("log-in"));
  return { ok: false, message: authErrorMessage(error) };
}

export async function signOut(): Promise<AuthResult> {
  const { error } = await browserClient().auth.signOut();
  if (!error) return { ok: true };
  if (!ownerCanFix(error)) reportInBrowser(new LoginError("log-out"));
  return { ok: false, message: authErrorMessage(error) };
}
