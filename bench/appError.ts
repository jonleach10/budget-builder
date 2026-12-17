/**
 * What counts as the app showing an error after a timed click. Only the app's
 * own error UI does: a Notice or FieldError in the error tone (text-ember-glow,
 * components/ui/notice.tsx), and Next's built-in error page, which this app
 * shows for a thrown error since it has no error.tsx of its own.
 *
 * A bare role="alert" is not an error. Next's route announcer is one
 * (next/dist/client/components/app-router-announcer.js), a 1-pixel div in a
 * shadow root that says the new screen's name when a navigation changes the
 * title, so a check that took any non-empty alert failed clicks that worked.
 */

/** Every element that may hold a message. The page reads each one's facts. */
export const MESSAGE_SELECTOR = '[role="alert"], [role="status"], #__next_error__ h1';

/** The facts the page reads from each visible element MESSAGE_SELECTOR finds. */
export type ShownMessage = {
  text: string;
  /** It holds, or is, an element in the app's error tone. */
  errorTone: boolean;
  /** It's inside Next's built-in error page. */
  errorPage: boolean;
};

/**
 * Runs in the page, through Playwright's evaluateAll, so it uses nothing from
 * outside its own body.
 */
export function readMessages(nodes: readonly Element[]): ShownMessage[] {
  const ERROR_TONE = "text-ember-glow";
  return nodes.map((node) => ({
    text: (node.textContent ?? "").trim(),
    errorTone: node.classList.contains(ERROR_TONE) || node.querySelector(`.${ERROR_TONE}`) !== null,
    errorPage: node.closest("#__next_error__") !== null,
  }));
}

/** The texts of the messages that are the app's errors, in page order. */
export function appErrors(messages: readonly ShownMessage[]): string[] {
  return messages
    .filter((message) => message.errorTone || message.errorPage)
    .map((message) => message.text);
}
