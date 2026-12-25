import type { getClient } from "@sentry/nextjs";

/**
 * The SDK reads frames from the stack's text. In Node and Chrome that text
 * starts with the message. It's written once, when the error is made or its
 * stack is first read, and never again. So if the message is replaced after
 * that, a line of the old one could pass for a frame while the scrubber checks
 * the new one. This runs on the error itself, because a report no longer holds
 * the stack's text. See docs/adr/0015.
 */

/** The class at the start of the text. Node adds its own errors' code after it. */
const CLASS_NAME = /^[\w$.]+(?: \[\w+\])?/;

/**
 * A line of a Safari stack, such as "saveRow@https://example.com/a.js:1:2".
 * Safari writes no message. Code with no address, such as a browser
 * extension's, ends at the "@".
 */
const SAFARI_LINE = /^(?:[^@:]*@(?:\S*|\[native code\])|\[native code\])$/;

function isSafariStack(stack: string): boolean {
  return stack.trimEnd().split("\n").every((line) => SAFARI_LINE.test(line));
}

/**
 * Any class's name will do, because the text can be written before the error's
 * own class names itself. A name is one word, so it can't hold a frame.
 */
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
      // In a new object, because the SDK compares the next error with this one to drop a repeat.
      const values = event.exception?.values?.map((exception) => ({ ...exception, stacktrace: undefined }));
      event.exception = { ...event.exception, values };
    });
  },
};
