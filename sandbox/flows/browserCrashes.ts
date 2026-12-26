import type { Page } from "./test.ts";

/**
 * Makes the app crash while it draws in the browser, with no test code in the
 * app: one of the browser's own functions answers the call named here with
 * something that throws as soon as the app reads it. If the app or Next stops
 * making that call, the page opens as usual and the flow fails, though nothing
 * is broken. Then pick another call.
 */
const CALLS = {
  // features/transactions/TransactionsScreen.tsx asks which layout to draw. No other screen does.
  Transactions: { on: "window", name: "matchMedia", asks: "(min-width: 48rem)", reads: "matches" },
  // Next's route announcer, which is outside every page of the app and inside the global error page's reach.
  "the whole app": { on: "document", name: "getElementsByName", asks: "next-route-announcer", reads: "0" },
} as const;

/**
 * From the next page load on, until `letItWork`. The error is the browser's own,
 * and quotes the start of `text`, as a crash over a bank row would.
 *
 * Nothing written here may be running when it throws. WebKit hides an error
 * thrown by code with no address, as all code added from outside has, and says
 * only "Script error." So the getter is the browser's own JSON.parse, and the
 * app's code is what called it.
 */
export async function crashInTheBrowser(page: Page, what: keyof typeof CALLS, text: string): Promise<void> {
  await page.addInitScript(
    ({ call, planted }) => {
      const owner = (call.on === "window" ? window : document) as unknown as Record<string, (asked: string) => unknown>;
      const real = owner[call.name].bind(owner);
      const broken = Object.defineProperty({ addEventListener() {}, removeEventListener() {} }, call.reads, {
        get: JSON.parse.bind(null, planted),
      });
      owner[call.name] = (asked) => (asked === call.asks && !("letItWork" in window) ? broken : real(asked));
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
