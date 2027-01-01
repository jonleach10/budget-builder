import type { CrashPlace } from "./browser";
import { routeOfAddress } from "./routes";

const CRASHES = ["error", "unhandledrejection"] as const;

/** The SDK asks for this many as it starts. Before that, Chrome keeps only 10 lines of a stack. */
const STACK_LINES = 50;

/** As many as the SDK's sender takes at once. It drops the rest. */
const MOST_HELD = 40;

const FIRST_RETRY_MS = 5_000;
const LONGEST_RETRY_MS = 60_000;

/**
 * Starts the browser's reports once the page has loaded, so the page doesn't wait for
 * the SDK's code. Until that's here this holds each crash in memory, as the browser
 * told it, and the first one asks for the code at once. Then the SDK hears each one as
 * if it had just happened, so it's scrubbed like any other, and its report has the
 * crash's own route and time. Nothing held is kept elsewhere or sent from here. Without
 * a key nothing is held or loaded. See docs/adr/0015.
 */
export function startReportsWhenLoaded(
  key: string | undefined,
  load: () => Promise<Pick<typeof import("./browser"), "startBrowserReports">> = () => import("./browser"),
): void {
  if (!key) return;

  const early: (CrashPlace & { event: Event })[] = [];
  let telling: CrashPlace | undefined;
  let asked = false;
  let retryMs = FIRST_RETRY_MS;

  function hold(event: Event): void {
    if (early.length < MOST_HELD) {
      early.push({ event, route: routeOfAddress(globalThis.location.pathname), at: Date.now() / 1000 });
    }
    void start();
  }

  /** Asks once. After a failed download only the timer asks again, however many crashes follow. */
  async function start(): Promise<void> {
    if (asked) return;
    asked = true;
    try {
      const { startBrowserReports } = await load();
      startBrowserReports(key, undefined, () => telling);
    } catch {
      setTimeout(() => {
        asked = false;
        void start();
      }, retryMs);
      retryMs = Math.min(retryMs * 2, LONGEST_RETRY_MS);
      return;
    }
    for (const type of CRASHES) globalThis.removeEventListener(type, hold);
    for (const crash of early.splice(0)) {
      // The SDK makes each report before dispatchEvent returns, so this is the right one's place.
      telling = crash;
      // Next stops a redirect's error and goes there. Hearing it again, it would go again.
      if (!crash.event.defaultPrevented) globalThis.dispatchEvent(crash.event);
    }
    telling = undefined;
  }

  Error.stackTraceLimit = STACK_LINES;
  for (const type of CRASHES) globalThis.addEventListener(type, hold);
  if (document.readyState === "complete") void start();
  else globalThis.addEventListener("load", () => void start(), { once: true });
}
