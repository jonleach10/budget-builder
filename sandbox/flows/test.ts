import { type BrowserContext, expect, type Locator, test as base } from "@playwright/test";
import { recordTyping, typingRecord } from "./typingRecord.ts";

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
 * Fills a field and sees that it took. An amount typed right after another field has been
 * lost now and then, in the split form and on a trip. The cause isn't known (#277), so typing
 * it again prints the record of what happened, also when the flow then passes. LATE-11 is
 * the flow for typing that a notice would interrupt.
 */
export function fillIn(field: Locator, text: string): Promise<void> {
  let tries = 0;
  return expect(async () => {
    tries += 1;
    if (tries > 1) {
      console.log(`Typed again, because the field didn't take it: ${field}\n${await typingRecord(field.page())}\nEND`);
    }
    await field.fill(text);
    await expect(field).toHaveValue(text, { timeout: 500 });
  }).toPass({ timeout: 10_000 });
}

/** Every flow fails if the policy blocked something. A flow that blocks on purpose empties the list. */
export const test = base.extend<{ blocked: string[]; recorded: void }>({
  // A flow that fails prints what happened to its text fields.
  recorded: [
    async ({ context, page }, provide, info) => {
      await recordTyping(context);
      await provide();
      if (info.status === info.expectedStatus) return;
      const record = await typingRecord(page);
      console.log(`What was typed before the failure:\n${record}\nEND`);
    },
    { auto: true },
  ],
  blocked: [
    async ({ context }, provide) => {
      const blocked = await watchPolicy(context);
      await provide(blocked);
      expect(blocked).toEqual([]);
    },
    { auto: true },
  ],
});
