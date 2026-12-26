/**
 * The whole answer to a save with no full session. Next gives the page an
 * answer's text only when its type is exactly `text/plain`.
 */
export const LOGGED_OUT_REPLY = "logged-out";

/** What a save says when the owner is logged out, such as from another tab. */
export const LOGGED_OUT = {
  ok: false,
  message: "This change wasn't saved, because you're logged out. Log in, then try again here.",
} as const;

/** What Back Up says when the owner is logged out. It reads in the browser, so the proxy never answers it. */
export const LOGGED_OUT_BACKUP = {
  ok: false,
  message: "No file was made, because you're logged out. Log in, then try the backup again.",
} as const;

/** Whether a failed save failed because of the session, not the connection. */
export function isLoggedOut(error: unknown): boolean {
  return error instanceof Error && error.message === LOGGED_OUT_REPLY;
}

/** Whether a message gets a Log In button. Screens keep only a result's text. */
export function asksToLogIn(message: string): boolean {
  return message === LOGGED_OUT.message || message === LOGGED_OUT_BACKUP.message;
}
