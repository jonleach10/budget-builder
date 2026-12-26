/** Lowercase, so the proxy's value replaces the config's if both ever apply. */
export const POLICY_HEADER = "content-security-policy";

/**
 * The addresses' origins. One that's missing or isn't a web address is left
 * out, so a mistyped Sentry key stops reports, not the app.
 */
function originsOf(addresses: readonly (string | undefined)[]): string[] {
  return addresses.flatMap((address) => {
    if (!address || !URL.canParse(address)) return [];
    const { protocol, origin } = new URL(address);
    return protocol === "https:" || protocol === "http:" ? [origin] : [];
  });
}

/**
 * What the browser may load and connect to. Scripts need the app's own address
 * or this request's nonce. `strict-dynamic` stays out, because it would turn
 * `'self'` off, and a click inside the app loads scripts with another nonce.
 * Styles may be inline: charts and dialogs need it, and a style can't run code.
 */
export function contentSecurityPolicy(
  nonce: string,
  connectTo: readonly (string | undefined)[],
): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    ["connect-src 'self'", ...originsOf(connectTo)].join(" "),
    "object-src 'none'",
    "frame-src 'none'",
    "worker-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}
