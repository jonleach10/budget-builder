import { describe, expect, it } from "vitest";
import { DatabaseError } from "@/lib/databaseError";
import { ReadRowsError } from "@/lib/readAllRows";
import { framesAreFromCode } from "./stackText";

/** A line of a message the SDK would read as a frame in one of the app's files. */
const PLANTED_FRAME = "    at REWE (/a/.next/server/a.js:12:50)";
const CODE = "    at store (/var/task/.next/server/chunks/ssr/a.js:12:3456)";

/** An error with the message it has now, and its stack's text as it was once written. */
function withStack(stack: string, message: string): Error {
  return Object.assign(new Error(message), { stack });
}

describe("framesAreFromCode", () => {
  it.each([
    ["an error nobody changed", new TypeError("SAMPLE REWE")],
    ["the app's own errors", new DatabaseError("read-rules")],
    [
      "one of them whose stack was written before it named itself",
      Object.assign(new DatabaseError("read-rules"), { stack: `Error: A database request failed.\n${CODE}` }),
    ],
    ["a failed read", new ReadRowsError("read-rules")],
    ["an error with no message", new Error()],
    ["one of Node's own, with its code in the first line", withStack(`TypeError [ERR_X]: SAMPLE\n${CODE}`, "SAMPLE")],
    ["a message of more than one line", withStack(`Error: SAMPLE\nREWE\n${CODE}`, "SAMPLE\nREWE")],
    ["a stack with no text", withStack("", "SAMPLE")],
    ["thrown text, which has no stack of its own", "SAMPLE REWE"],
    ["nothing", undefined],
  ])("is true for %s", (_name, thrown) => {
    expect(framesAreFromCode(thrown)).toBe(true);
  });

  // Safari's stacks hold no message, so nothing in them can be out of date.
  it.each([
    ["a named function", "saveRow@https://example.com/_next/static/chunks/a.js:12:3456"],
    ["no function name", "@https://example.com/_next/static/chunks/a.js:1:99"],
    ["code outside a function", "module code@https://example.com/_next/static/chunks/a.js:1:99"],
    ["the browser's own code", "forEach@[native code]\nsaveRow@https://example.com/_next/static/chunks/a.js:12:3456"],
    ["a line that is only the browser's own code", "saveRow@https://example.com/_next/static/a.js:1:2\n[native code]"],
    // As WebKit wrote it in ERR-01, for code from a browser extension or a test.
    ["code with no address", "@\n@https://example.com/_next/static/chunks/a.js:2:33416\nonClick@https://example.com/_next/static/chunks/a.js:2:15673"],
    ["a named function with no address", "pushState@\nonClick@https://example.com/_next/static/chunks/a.js:2:15673"],
  ])("is true for a Safari stack with %s, whatever the message is now", (_name, stack) => {
    expect(framesAreFromCode(withStack(stack, "Replaced."))).toBe(true);
  });

  it.each([
    ["was replaced", withStack(`Error: x\n${PLANTED_FRAME}\n${CODE}`, "Replaced.")],
    ["was cleared", withStack(`Error: x\n${PLANTED_FRAME}\n${CODE}`, "")],
    ["was cut short inside a line", withStack(`Error: Row failed for\n${PLANTED_FRAME}`, "Row failed")],
    ["got longer", withStack(`Error: x\n${CODE}`, "x, and more")],
    ["was replaced, and held an email", withStack(`Error: sample@example.com\n${PLANTED_FRAME}`, "Replaced.")],
    ["was replaced, and could be a Safari line", withStack(`Error: x\nREWE@/_next/static/a.js:1:2`, "Replaced.")],
    ["isn't text", Object.assign(new Error("x"), { message: { row: "SAMPLE" } })],
    ["can't be read", Object.defineProperty(new Error("x"), "message", { get: () => { throw new Error("no"); } })],
  ])("is false when the message %s", (_name, thrown) => {
    expect(framesAreFromCode(thrown)).toBe(false);
  });

  it.each([
    ["an object, whose frames could be those of an error inside it", { error: new Error("x") }],
    ["an error with a second stack, which the SDK would read instead", Object.assign(new Error("x"), { stacktrace: PLANTED_FRAME })],
  ])("is false for %s", (_name, thrown) => {
    expect(framesAreFromCode(thrown)).toBe(false);
  });
});
