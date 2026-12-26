/** The parts of the window the guard uses. */
export type PageWindow = {
  fetch: typeof fetch;
  location: { href: string };
};

/** How long to wait before asking again: each time longer, then every 3 seconds. */
const WAITS_MS = [250, 500, 1000, 2000, 3000];

const pause = (milliseconds: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

/** Next's router asks for a page with this header, and marks the ones it fetches ahead. */
function isPageRequest(init: RequestInit | undefined): boolean {
  const headers = new Headers(init?.headers);
  return headers.has("rsc") && !headers.has("next-router-prefetch");
}

/** Waits for the whole reply, so one that's cut off partway fails here, not in Next. */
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
 * When a page request fails, Next loads that request's address in full, and
 * doesn't check for a newer page change. Safari also cancels every other
 * request as a full load starts, which Next takes for more lost requests. So
 * with two page changes on their way, one lost request could undo the second.
 *
 * Here, a lost request only fails if it belongs to the latest page change, and
 * then the full load goes to the right place. An older one is asked for again,
 * quietly, until it's answered or the page goes. It can't just be dropped: a
 * newer page can share parts that the older request is still to bring.
 *
 * Only the router's own page requests are touched, never a save, which mustn't
 * be sent twice. Gives the function to call as each page change starts.
 */
export function keepLastPageChange(win: PageWindow, wait = pause): () => void {
  const send = win.fetch.bind(win);
  let changes = 0;

  async function askForPage(...request: Parameters<typeof fetch>): Promise<Response> {
    const change = changes;
    const from = win.location.href;
    // A view chosen in place changes the address without a page change.
    const isLatest = () => change === changes && from === win.location.href;

    for (let tries = 0; ; tries += 1) {
      try {
        return await whole(await send(...request));
      } catch (error) {
        if (isLatest() || request[1]?.signal?.aborted) throw error;
        await wait(WAITS_MS[Math.min(tries, WAITS_MS.length - 1)]);
      }
    }
  }

  win.fetch = (...request) => (isPageRequest(request[1]) ? askForPage(...request) : send(...request));
  return () => {
    changes += 1;
  };
}
