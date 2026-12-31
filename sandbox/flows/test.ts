import { type BrowserContext, expect, type Locator, test as base } from "@playwright/test";

export * from "@playwright/test";

const MARK = "Blocked by the security policy:";

/**
 * Everything the security policy blocks in this session, as it happens. A test
 * that opens a session of its own calls this before the first page opens.
 */
export async function watchPolicy(context: BrowserContext): Promise<string[]> {
  const blocked: string[] = [];
  context.on("console", (message) => {
    if (message.text().startsWith(MARK)) blocked.push(message.text());
  });
  await context.addInitScript((mark) => {
    document.addEventListener("securitypolicyviolation", (event) => {
      console.warn(`${mark} ${event.effectiveDirective} ${event.blockedURI || "inline"} on ${location.pathname}`);
    });
  }, MARK);
  return blocked;
}

/**
 * Fills a field and sees that it took. On GitHub an amount typed on a trip has been lost
 * now and then, and nothing was found in the app that takes it. LATE-11 is the flow for
 * typing that a notice would interrupt.
 */
export function fillIn(field: Locator, text: string): Promise<void> {
  return expect(async () => {
    await field.fill(text);
    await expect(field).toHaveValue(text, { timeout: 500 });
  }).toPass({ timeout: 10_000 });
}

/** Every flow fails if the policy blocked something. A flow that blocks on purpose empties the list. */
export const test = base.extend<{ blocked: string[] }>({
  blocked: [
    async ({ context }, provide) => {
      const blocked = await watchPolicy(context);
      await provide(blocked);
      expect(blocked).toEqual([]);
    },
    { auto: true },
  ],
});
