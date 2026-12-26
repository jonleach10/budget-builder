/** The parts of the window the guard uses. */
export type PageWindow = {
  fetch: typeof fetch;
  location: { href: string; assign: (url: string) => void; replace: (url: string) => void };
};

/** The page the owner chose last, and the address that showed when they did. */
type Choice = { url: string; from: string; replaces: boolean; loading: boolean };

const RETRY_MS = 3_000;

const pause = () => new Promise<void>((resolve) => setTimeout(resolve, RETRY_MS));

/** Every request Next's router makes for a page, fetched ahead or not. A save isn't one. */
function isPageRequest(init: RequestInit | undefined): boolean {
  return new Headers(init?.headers).has("rsc");
}

/**
 * Keeps the owner on the page they chose last when a page request is lost.
 *
 * Next 16.5 gets this wrong in two ways. It loads the lost request's address in
 * full without checking for a newer choice, so an older request can undo the
 * last choice. And when a click uses a page that's still being fetched ahead,
 * and that fetch is lost, Next shows an empty page and asks for nothing more.
 *
 * So while a choice is still waiting for its page, any lost page request loads
 * that choice in full, and Next never hears about it. If the connection is gone,
 * the browser shows its own error at that address, and a reload tries again.
 *
 * Replies pass through untouched, and so does every request that isn't the
 * router's: a save mustn't be sent twice. Gives the function to call as each
 * page change starts, which is Next's `onRouterTransitionStart`.
 */
export function keepLastPageChange(win: PageWindow, wait = pause): (url: string, type: string) => void {
  const send = win.fetch.bind(win);
  let last: Choice | null = null;

  /** The choice that hasn't shown yet: its address isn't the page's until it does. */
  function waiting(): Choice | null {
    const here = win.location.href;
    return last !== null && last.from === here && last.url !== here ? last : null;
  }

  function loadInFull(choice: Choice): void {
    // Safari cancels every other request as a full load starts, and each one lands here.
    if (choice.loading) return;
    choice.loading = true;
    if (choice.replaces) win.location.replace(choice.url);
    else win.location.assign(choice.url);
  }

  async function askForPage(...request: Parameters<typeof fetch>): Promise<Response> {
    const during = last;
    const from = win.location.href;

    for (;;) {
      try {
        return await send(...request);
      } catch (error) {
        if (request[1]?.signal?.aborted) throw error;
        const choice = waiting();
        if (choice !== null) {
          loadInFull(choice);
          return new Promise(() => {});
        }
        // Nothing newer was chosen, so Next does the right thing with it.
        if (during === last && from === win.location.href) throw error;
        // A newer page shows already. Next would leave it for this older one, and
        // would never ask again for a request that got no answer at all.
        await wait();
      }
    }
  }

  win.fetch = (...request) => (isPageRequest(request[1]) ? askForPage(...request) : send(...request));

  return (url, type) => {
    const from = win.location.href;
    last = { url: new URL(url, from).href, from, replaces: type === "replace", loading: false };
  };
}
