/**
 * The settings the benchmark builds and serves the app with. The Sentry ones are
 * always blank, as in sandbox/cli.ts, so a benchmark never sends an error report
 * or uploads a source map with a key or token from the shell.
 */
export function benchAppEnv(supabaseUrl: string, publishableKey: string): Record<string, string> {
  return {
    NEXT_PUBLIC_SUPABASE_URL: supabaseUrl,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publishableKey,
    NEXT_PUBLIC_SENTRY_DSN: "",
    SENTRY_AUTH_TOKEN: "",
  };
}
