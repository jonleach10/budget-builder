import { routeOfAddress } from "./routes";

/** A crash from before the SDK is here: what the browser said, and the route it was on. */
type EarlyCrash = { event: Event; route: string };

const CRASHES = ["error", "unhandledrejection"] as const;

/** The SDK asks for this many as it starts. Before that, Chrome keeps only 10 lines of a stack. */
const STACK_LINES = 50;

const MOST_HELD = 50;
const FIRST_RETRY_MS = 5_000;

function thrownIn(event: Event): unknown {
  return "reason" in event ? event.reason : (event as ErrorEvent).error;
}

/**
 * Starts the browser's reports once the page has loaded, so the page doesn't wait for
 * the SDK's code. Until that's here this holds each crash in memory, as the browser
 * told it, and a crash asks for the code at once. Then the SDK hears each one as if it
 * had just happened, so it's scrubbed like any other. Nothing held is kept elsewhere or
 * sent from here. Without a key nothing is held or loaded. See docs/adr/0015.
 */
export function startReportsWhenLoaded(
  key: string | undefined,
  load: () => Promise<Pick<typeof import("./browser"), "startBrowserReports">> = () => import("./browser"),
): void {
  if (!key) return;

  const early: EarlyCrash[] = [];
  let asked = false;
  let retryMs = FIRST_RETRY_MS;

  function hold(event: Event): void {
    if (early.length < MOST_HELD) {
      early.push({ event, route: routeOfAddress(globalThis.location.pathname) });
    }
    void start();
  }

  async function start(): Promise<void> {
    if (asked) return;
    asked = true;
    try {
      const { startBrowserReports } = await load();
      startBrowserReports(key, undefined, new Map(early.map(({ event, route }) => [thrownIn(event), route])));
    } catch {
      asked = false;
      setTimeout(() => void start(), retryMs);
      retryMs *= 2;
      return;
    }
    for (const type of CRASHES) globalThis.removeEventListener(type, hold);
    for (const { event } of early) {
      // Next stops a redirect's error and goes there. Hearing it again, it would go again.
      if (!event.defaultPrevented) globalThis.dispatchEvent(event);
    }
  }

  Error.stackTraceLimit = STACK_LINES;
  for (const type of CRASHES) globalThis.addEventListener(type, hold);
  if (document.readyState === "complete") void start();
  else globalThis.addEventListener("load", () => void start(), { once: true });
}
