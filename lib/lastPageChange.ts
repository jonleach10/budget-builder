import { settle, unsettle } from "./settled";

/** The parts of the window the guard uses. */
export type PageWindow = {
  fetch: typeof fetch;
  history: { state: unknown };
  location: { href: string; assign: (url: string) => void; replace: (url: string) => void };
};

/** The page the owner chose last, and the history state that was there when they did. */
type Choice = { url: string; madeOn: unknown; replaces: boolean; loading: boolean };

const RETRY_MS = 3_000;

const pause = () => new Promise<void>((resolve) => setTimeout(resolve, RETRY_MS));

/** Every request Next's router makes for a page, fetched ahead or not. A save isn't one. */
function isPageRequest(init: RequestInit | undefined): boolean {
  return new Headers(init?.headers).has("rsc");
}

/**
 * Waits for the whole reply, because Safari can cancel one that has started. No
 * screen shows part of its page, so nothing shows later than it did.
 */
async function whole(reply: Response): Promise<Response> {
  const bytes = await reply.arrayBuffer();
  const copy = new Response(bytes.byteLength === 0 ? null : bytes, reply);
  // Next reads these two as well, and a new Response has neither.
  return Object.defineProperties(copy, {
    url: { value: reply.url },
    redirected: { value: reply.redirected },
  });
}

/**
 * Keeps the owner on the page they chose last when a page request is lost.
 *
 * Next 16.5 gets this wrong in two ways. It loads the lost request's address in
 * full without checking for a newer choice, and Safari cancels every other
 * request as a full load starts, so an older request can undo the last choice.
 * And when a click uses a page that's still being fetched ahead, and that fetch
 * is lost or refused, Next shows an empty page and asks for nothing more.
 *
 * So while a choice is still waiting for its page, any page request that brings
 * no page loads that choice in full, and Next never hears about it. If the
 * connection is gone, the browser shows its own error at that address, and a
 * reload tries again.
 *
 * Only the router's requests for pages are touched, never a save, which mustn't
 * be sent twice. Gives the function to call as each page change starts, which is
 * Next's `onRouterTransitionStart`.
 */
export function keepLastPageChange(win: PageWindow, wait = pause): (url: string, type: string) => void {
  const send = win.fetch.bind(win);
  let last: Choice | null = null;
  let endPauses: (() => void)[] = [];

  /**
   * The choice that hasn't shown yet. Every change of address, by Next or in place
   * by a tab, a view or a filter, gives the history a new state object. So once
   * its page has shown, a choice never waits again, even if the address it was
   * made from comes back. Comparing addresses would miss that.
   */
  function waiting(): Choice | null {
    if (last === null || last.madeOn !== win.history.state) return null;
    return last.url === win.location.href ? null : last;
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
      const result = await settle(send(...request).then(whole));
      if ("value" in result && result.value.ok) return result.value;
      if (request[1]?.signal?.aborted) return unsettle(result);

      const choice = waiting();
      if (choice !== null) {
        loadInFull(choice);
        return new Promise(() => {});
      }
      // Nothing newer was chosen, so Next does the right thing with a lost
      // request. It does with a refused one too, which asking again won't change.
      const isNewest = during === last && from === win.location.href;
      if (isNewest || "value" in result) return unsettle(result);
      // A newer page shows already, and Next would leave it for this older one. A
      // new choice ends the pause, because it may be for this very page.
      await Promise.race([wait(), new Promise<void>((resolve) => endPauses.push(resolve))]);
    }
  }

  win.fetch = (...request) => (isPageRequest(request[1]) ? askForPage(...request) : send(...request));

  return (url, type) => {
    last = {
      url: new URL(url, win.location.href).href,
      madeOn: win.history.state,
      replaces: type === "replace",
      loading: false,
    };
    for (const end of endPauses) end();
    endPauses = [];
  };
}
