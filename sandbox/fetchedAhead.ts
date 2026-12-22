import { expect, type Page, type Request } from "@playwright/test";

/** How long no new request may start before the fetches count as done. */
const QUIET_MS = 250;

/**
 * Runs `act`, such as a hover on a link, then waits until everything it fetches
 * for this path has landed. Next asks for the route first and for the page's
 * data after it, so one landed response isn't yet a page fetched ahead.
 */
export async function fetchedAhead(
  page: Page,
  path: string,
  act: () => Promise<void>,
): Promise<void> {
  const open = new Set<Request>();
  let landed = 0;
  const asked = (request: Request) => {
    if (new URL(request.url()).pathname === path) open.add(request);
  };
  const ended = (request: Request) => {
    if (open.delete(request)) landed += 1;
  };

  page.on("request", asked);
  page.on("requestfinished", ended);
  page.on("requestfailed", ended);
  try {
    await act();
    let before = 0;
    await expect
      .poll(
        () => {
          const quiet = open.size === 0 && landed > 0 && landed === before;
          before = landed;
          return quiet;
        },
        { intervals: [QUIET_MS] },
      )
      .toBe(true);
  } finally {
    page.off("request", asked);
    page.off("requestfinished", ended);
    page.off("requestfailed", ended);
  }
}
