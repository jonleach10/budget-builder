import type { Page } from "@playwright/test";

/** One save, kept in the browser until the test lets it go or drops it. */
export type HeldSave = {
  /** Resolves once the page has sent the save. */
  sent: Promise<unknown>;
  /** Lets the save reach the server, and waits for its whole reply. */
  send: () => Promise<void>;
  /** Fails the save as a lost connection would. */
  drop: () => Promise<void>;
};

const isSave = (request: { method: () => string }) => request.method() === "POST";

/**
 * Holds the next save, so a test can act while it runs. Every save is a POST,
 * and ones after the first go straight through.
 */
export async function holdNextSave(page: Page): Promise<HeldSave> {
  let release: (how: "send" | "drop") => void = () => {};
  const released = new Promise<"send" | "drop">((done) => {
    release = done;
  });
  let held = false;

  await page.route("**/*", async (route) => {
    if (held || !isSave(route.request())) return route.fallback();
    held = true;
    const how = await released;
    // A request the page has given up on can't be continued.
    await (how === "send" ? route.continue() : route.abort()).catch(() => undefined);
  });

  return {
    sent: page.waitForRequest(isSave),
    async send() {
      const reply = page.waitForResponse((response) => isSave(response.request()));
      release("send");
      await (await reply).finished();
    },
    async drop() {
      const failed = page.waitForEvent("requestfailed", isSave);
      release("drop");
      await failed;
    },
  };
}

/**
 * Lets the next save reach the server and be stored, then loses its reply. The
 * promise it gives resolves once it's lost, and later saves go straight through.
 */
export async function loseNextReply(page: Page): Promise<{ lost: Promise<unknown> }> {
  let held = false;
  await page.route("**/*", async (route) => {
    if (held || !isSave(route.request())) return route.fallback();
    held = true;
    await route.fetch();
    await route.abort();
  });
  return { lost: page.waitForEvent("requestfailed", isSave) };
}

/**
 * Lets the next save reach the server and be stored, and never gives the page its
 * reply. The promise it gives resolves once it's stored, and later saves go straight
 * through.
 */
export async function storeWithNoReply(page: Page): Promise<{ stored: Promise<void> }> {
  let held = false;
  let done = () => {};
  const stored = new Promise<void>((resolve) => {
    done = resolve;
  });
  await page.route("**/*", async (route) => {
    if (held || !isSave(route.request())) return route.fallback();
    held = true;
    await route.fetch();
    done();
  });
  return { stored };
}

/**
 * Waits for a reply's effects where the right result is that nothing changes,
 * so the page has nothing to wait for.
 */
export async function letReplySettle(page: Page): Promise<void> {
  await page.waitForTimeout(1_000);
}
