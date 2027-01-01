import { describe, expect, it } from "vitest";
import { withPolicy } from "./policy";

// Worked out with `printf 'alert(1)' | openssl dgst -sha256 -binary | base64`.
const HASH_OF_ALERT_1 = "'sha256-bhHHL3z2vDgxUt0W3dWQOrprscmda2Y5pLsLg4GF+pI='";

const page = (body: string) => `<!DOCTYPE html><html lang="en"><head><title>Demo</title></head><body>${body}</body></html>`;

describe("a demo page's policy", () => {
  it("comes first in the head, and leaves the rest of the page as it was", () => {
    const html = page("<p>Hello</p>");
    const [, policy] = /<head><meta http-equiv="Content-Security-Policy" content="([^"]*)"\/><title>/.exec(withPolicy(html)) ?? [];

    expect(policy).toContain("default-src 'none'");
    expect(withPolicy(html).replace(/<meta http-equiv[^>]*>/, "")).toBe(html);
  });

  it("allows each script in the page by its hash, once, and no other", () => {
    const html = withPolicy(page('<script>alert(1)</script><script id="_R_">alert(1)</script><script src="/a.js" async=""></script>'));

    expect(html).toContain(`script-src 'self' ${HASH_OF_ALERT_1}; `);
    expect(html).not.toMatch(/script-src[^;]*unsafe/);
  });

  it("names no script of its own in a page without one", () => {
    expect(withPolicy(page(""))).toContain("script-src 'self'; ");
  });

  it("refuses a page it can't protect", () => {
    expect(() => withPolicy("<p>No head</p>")).toThrow("no head");
  });
});
