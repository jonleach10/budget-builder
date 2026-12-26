import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Every flow fails when the security policy blocks something, because
 * sandbox/flows/test.ts listens for it. A flow that takes `test` from Playwright
 * itself would skip that and still pass.
 */

const FLOWS = readdirSync("sandbox/flows")
  .filter((name) => name.endsWith(".spec.ts"))
  .map((name) => `sandbox/flows/${name}`);

/** The modules a file imports from. */
function importsOf(path: string): string[] {
  return [...readFileSync(path, "utf8").matchAll(/\bfrom "([^"]+)"/g)].map(([, module]) => module);
}

describe("the policy listener", () => {
  it.each(FLOWS)("is in %s", (path) => {
    expect(importsOf(path)).toContain("./test.ts");
    expect(importsOf(path)).not.toContain("@playwright/test");
  });

  it("is in the sign-in, which covers Log In and Enter Code", () => {
    expect(importsOf("sandbox/signIn.setup.ts")).toContain("./flows/test.ts");
    expect(importsOf("sandbox/signIn.setup.ts")).not.toContain("@playwright/test");
  });

  // The shared listener only sees the test's own browser session.
  it.each(FLOWS)("watches every session %s opens itself", (path) => {
    const code = readFileSync(path, "utf8");
    // A page opened on the browser itself, not on a session, gets a new session too.
    const opened = code.match(/\.newContext\(|\bbrowser\.newPage\(/g)?.length ?? 0;
    const watched = code.match(/\bwatchPolicy\(/g)?.length ?? 0;
    expect(watched).toBe(opened);
  });
});
