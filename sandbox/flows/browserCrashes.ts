import type { Page } from "./test.ts";

/**
 * Makes the app crash while it draws in the browser, with no test code in the
 * app: one of the browser's own functions throws, only for the call named here.
 * If the app or Next stops making that call, the page opens as usual and the
 * flow fails, though nothing is broken. Then pick another call.
 */
const CALLS = {
  // features/transactions/TransactionsScreen.tsx asks which layout to draw. No other screen does.
  Transactions: { on: "window", name: "matchMedia", asks: "(min-width: 48rem)" },
  // Next's route announcer, which is outside every page of the app and inside the global error page's reach.
  "the whole app": { on: "document", name: "getElementsByName", asks: "next-route-announcer" },
} as const;

/** From the next page load on, until `letItWork`. The error quotes `text`, as a crash over a bank row would. */
export async function crashInTheBrowser(page: Page, what: keyof typeof CALLS, text: string): Promise<void> {
  await page.addInitScript(
    ({ call, planted }) => {
      const owner = (call.on === "window" ? window : document) as unknown as Record<string, (asked: string) => unknown>;
      const real = owner[call.name].bind(owner);
      owner[call.name] = (asked) => {
        if (asked === call.asks && !("letItWork" in window)) {
          throw Object.assign(new TypeError(`Row failed: ${planted}\n    at ${planted}:12:50`), { row: planted });
        }
        return real(asked);
      };
    },
    { call: CALLS[what], planted: text },
  );
}

/** The cause has passed, on the page that's open. */
export async function letItWork(page: Page): Promise<void> {
  await page.evaluate(() => {
    Object.assign(window, { letItWork: true });
  });
}
