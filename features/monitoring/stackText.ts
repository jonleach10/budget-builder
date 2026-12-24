import type { getClient } from "@sentry/nextjs";

/**
 * The SDK reads frames from the stack's text. In Node and Chrome that text
 * starts with the message as it was when the stack was made, so once a message
 * is replaced, a line of the old one could pass for a frame while the scrubber
 * checks the new one. This runs on the error itself, because a report no longer
 * holds the stack's text. See docs/adr/0015.
 */

/** The class at the start of the text. Node adds its own errors' code after it. */
const CLASS_NAME = /^[\w$.]+(?: \[\w+\])?/;

/** A line of a Safari stack, such as "saveRow@https://example.com/a.js:1:2". Safari writes no message. */
const SAFARI_LINE = /^(?:[^@:]*@(?:\S+|\[native code\])|\[native code\])$/;

function isSafariStack(stack: string): boolean {
  return stack.trimEnd().split("\n").every((line) => SAFARI_LINE.test(line));
}

/** The name may differ from the error's own, which a class often sets after its stack is made. */
function startsWithMessage(stack: string, message: string): boolean {
  const name = CLASS_NAME.exec(stack)?.[0];
  if (name === undefined) return false;
  const text = `${stack}\n`;
  return text.startsWith(`${name}: ${message}\n`) || (message === "" && text.startsWith(`${name}\n`));
}

/** Whether no frame read from what was thrown can be a line of an earlier message. */
export function framesAreFromCode(thrown: unknown): boolean {
  // Thrown text has no stack of its own, and the scrubber checks the text.
  if (typeof thrown !== "object" || thrown === null) return true;
  // The SDK takes the frames of an error it finds inside an object.
  if (!(thrown instanceof Error)) return false;

  try {
    // In the browser the SDK reads `stacktrace` in place of the stack.
    if ("stacktrace" in thrown) return false;
    const { stack, message } = thrown;
    if (!stack) return true;
    return typeof message === "string" && (startsWithMessage(stack, message) || isSafariStack(stack));
  } catch {
    return false;
  }
}

/** Takes the frames out of a report when they could hold a line of an earlier message. */
export const currentStacksOnly = {
  name: "CurrentStacksOnly",
  setup(client: NonNullable<ReturnType<typeof getClient>>): void {
    // Not beforeSend, which the SDK skips for reports of its own failures.
    client.on("beforeSendEvent", (event, hint) => {
      if (framesAreFromCode(hint?.originalException)) return;
      for (const exception of event.exception?.values ?? []) delete exception.stacktrace;
    });
  },
};
