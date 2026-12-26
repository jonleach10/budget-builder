/** What a save says once its time to be answered runs out. */
export const NO_ANSWER = {
  ok: false,
  message:
    "The server hasn't answered, so this change may still be saved. Reload the page to check.",
} as const;

/** What a save says when it wasn't sent, because an earlier one got no answer. */
export const RELOAD_FIRST = {
  ok: false,
  message:
    "This change wasn't saved, because the server hasn't answered an earlier one. Reload the page, then try again.",
} as const;

const READ_NOT_ANSWERED =
  "This can't be loaded, because the server hasn't answered. Reload the page, then try again.";

const RELOADS: readonly string[] = [NO_ANSWER.message, RELOAD_FIRST.message, READ_NOT_ANSWERED];

/** Whether a message gets a Reload button. Screens keep only a result's text. */
export function asksForReload(message: string): boolean {
  return RELOADS.includes(message);
}

/** The message for a request that only reads, which can't have changed anything. */
export function messageForRead(message: string): string {
  return asksForReload(message) ? READ_NOT_ANSWERED : message;
}

/** The page that sent the last save with no answer. In memory, so a reload clears it. */
let unanswered: { path: string } | null = null;

/**
 * Stops saves on the page at `path`, which sent a save that got no answer. Next
 * sends a page's saves one at a time, so a later one would wait unsent behind
 * the lost one, and could still go out after the owner gave up on it. Opening
 * another page moves Next on, so only this one stops.
 *
 * The late reply puts the page right, because it brings what's now stored. If
 * the reply fails instead, nobody knows what was stored, so the page stays as
 * it is until it's reloaded.
 */
export function markOutOfStep(path: string, reply: Promise<unknown>): void {
  const mine = { path };
  unanswered = mine;
  reply.then(
    () => {
      if (unanswered === mine) unanswered = null;
    },
    () => undefined,
  );
}

/** Whether a save from the page that's open now would wait behind a lost one. */
export function isOutOfStep(): boolean {
  return unanswered !== null && unanswered.path === window.location.pathname;
}
