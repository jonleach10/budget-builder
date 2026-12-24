import { describe, expect, it } from "vitest";
import { contentSecurityPolicy } from "./contentSecurityPolicy";

const SUPABASE = "https://made-up.supabase.co";
const KEY = "https://0123456789abcdef0123456789abcdef@o0.ingest.example.com/1";

/** The policy's rules by name, such as `script-src`. */
function rulesOf(policy: string): Map<string, string[]> {
  return new Map(
    policy.split("; ").map((rule) => {
      const [name, ...sources] = rule.split(" ");
      return [name, sources];
    }),
  );
}

describe("contentSecurityPolicy", () => {
  it("allows what the app loads, and nothing else", () => {
    expect(contentSecurityPolicy("made-up-nonce", [SUPABASE, KEY])).toBe(
      [
        "default-src 'self'",
        "script-src 'self' 'nonce-made-up-nonce'",
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data:",
        "font-src 'self'",
        "connect-src 'self' https://made-up.supabase.co https://o0.ingest.example.com",
        "object-src 'none'",
        "frame-src 'none'",
        "worker-src 'none'",
        "base-uri 'none'",
        "form-action 'self'",
        "frame-ancestors 'none'",
      ].join("; "),
    );
  });

  it("has no wildcard, no eval, and inline code only for styles", () => {
    const policy = contentSecurityPolicy("made-up-nonce", [SUPABASE, KEY]);

    expect(policy).not.toContain("*");
    expect(policy).not.toContain("unsafe-eval");
    const inline = [...rulesOf(policy)].filter(([, sources]) => sources.includes("'unsafe-inline'"));
    expect(inline.map(([name]) => name)).toEqual(["style-src"]);
  });

  it("names only an address's origin, so no key or path is in the header", () => {
    const policy = contentSecurityPolicy("made-up-nonce", [KEY]);

    expect(policy).not.toContain("0123456789abcdef");
    expect(rulesOf(policy).get("connect-src")).toEqual(["'self'", "https://o0.ingest.example.com"]);
  });

  it.each([[undefined], [""], ["not a key"], ["ftp://files.example.com"], ["data:text/plain,x"]])(
    "leaves out %j, and still gives a policy",
    (address) => {
      const policy = contentSecurityPolicy("made-up-nonce", [SUPABASE, address]);
      expect(rulesOf(policy).get("connect-src")).toEqual(["'self'", SUPABASE]);
    },
  );
});
