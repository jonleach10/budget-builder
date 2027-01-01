/**
 * The settings the benchmark builds and serves the app with. The Sentry ones are
 * always set, as in sandbox/cli.ts, so a real key or token in the shell is never used.
 */
export function appEnv(supabaseUrl: string, publishableKey: string): Record<string, string> {
  return {
    NEXT_PUBLIC_SUPABASE_URL: supabaseUrl,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publishableKey,
    NEXT_PUBLIC_SENTRY_DSN: "",
    SENTRY_AUTH_TOKEN: "",
  };
}
