import type { Page } from "@playwright/test";

/** One page's requests, kept in the browser until the test lets them go or loses them. */
export type HeldPage = {
  /** Resolves once the app has asked for the page. */
  asked: Promise<unknown>;
  letGo: () => void;
  /** Fails them as a lost connection would, and waits until one has failed. */
  lose: () => Promise<void>;
};

/**
 * Holds every request the app makes for the page at this address, fetched ahead
 * or not. A full page load is the browser's own, so it always goes through: it's
 * what Next does when it can't fetch a page.
 */
export async function holdPageAt(page: Page, isAt: (url: URL) => boolean): Promise<HeldPage> {
  let release: (how: "letGo" | "lose") => void = () => {};
  const released = new Promise<"letGo" | "lose">((done) => {
    release = done;
  });
  await page.route(isAt, async (route) => {
    const how = route.request().isNavigationRequest() ? "letGo" : await released;
    // A request the page has given up on can't be continued.
    await (how === "lose" ? route.abort() : route.continue()).catch(() => undefined);
  });
  const isPage = (request: { url: () => string }) => isAt(new URL(request.url()));
  return {
    asked: page.waitForRequest(isPage),
    letGo: () => release("letGo"),
    async lose() {
      const failed = page.waitForEvent("requestfailed", isPage);
      release("lose");
      await failed;
    },
  };
}
