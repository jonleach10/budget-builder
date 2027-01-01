import { createHash } from "node:crypto";

/** The scripts Next writes into a page itself. One with an address has attributes before its end. */
const INLINE_SCRIPT = /<script(?: id="[^"]*")?>([\s\S]*?)<\/script>/g;

const hashOf = (script: string) => `'sha256-${createHash("sha256").update(script, "utf8").digest("base64")}'`;

/** What a page of the demo may do: run its own code, use its own files, and nothing else. */
function policyFor(html: string): string {
  const scripts = new Set([...html.matchAll(INLINE_SCRIPT)].map(([, script]) => hashOf(script)));
  return [
    "default-src 'none'",
    `script-src 'self' ${[...scripts].join(" ")}`.trimEnd(),
    // One style attribute in the page, and the dialogs' own style elements.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");
}

/**
 * The page with its policy in it, before anything the policy is about. It sits in the
 * page because it names that page's scripts, so a new build changes nothing on the site
 * that serves it. Who may frame the demo is the site's to say, in a header.
 */
export function withPolicy(html: string): string {
  const start = /<head>/.exec(html);
  if (start === null) throw new Error("A page of the demo has no head to put its policy in.");
  const at = start.index + start[0].length;
  const meta = `<meta http-equiv="Content-Security-Policy" content="${policyFor(html)}"/>`;
  return html.slice(0, at) + meta + html.slice(at);
}
