import { describe, expect, it } from "vitest";
import { appErrors, readMessages, type ShownMessage } from "./appError.ts";

// As the page reads them, one per element MESSAGE_SELECTOR finds.
const announcer: ShownMessage = { text: "Budget", errorTone: false, errorPage: false };
const fieldError: ShownMessage = {
  text: "A category called Dining already exists.",
  errorTone: true,
  errorPage: false,
};
const errorNotice: ShownMessage = {
  text: "The server can't be reached. Check your connection and try again.",
  errorTone: true,
  errorPage: false,
};
const doneNotice: ShownMessage = { text: "Budget saved.", errorTone: false, errorPage: false };
const nextErrorPage: ShownMessage = { text: "This page couldn’t load", errorTone: false, errorPage: true };

/** Just enough of an Element for readMessages: a class list, descendants by class, and ancestors by ID. */
function element({
  text,
  classes = [],
  holds = [],
  inside = [],
}: {
  text: string;
  classes?: string[];
  holds?: string[];
  inside?: string[];
}): Element {
  return {
    textContent: text,
    classList: { contains: (name: string) => classes.includes(name) },
    querySelector: (css: string) => (holds.some((name) => css === `.${name}`) ? ({} as Element) : null),
    closest: (css: string) => (inside.some((id) => css === `#${id}`) ? ({} as Element) : null),
  } as unknown as Element;
}

describe("readMessages", () => {
  it("reads Next's route announcer as no error: no error tone, no error page", () => {
    // app-router-announcer.js: a div with role=alert, its text the new screen's name.
    expect(readMessages([element({ text: "Budget" })])).toEqual([announcer]);
  });

  it("reads a FieldError as the error tone, from the line inside it", () => {
    expect(readMessages([element({ text: ` ${fieldError.text} `, holds: ["text-ember-glow"] })])).toEqual([
      fieldError,
    ]);
  });

  it("reads Next's error page heading as the error page", () => {
    expect(readMessages([element({ text: nextErrorPage.text, inside: ["__next_error__"] })])).toEqual([
      nextErrorPage,
    ]);
  });
});

describe("appErrors", () => {
  it("ignores Next's route announcer, a role=alert that names the new screen", () => {
    expect(appErrors([announcer])).toEqual([]);
  });

  it("still catches a real error alert beside the announcer", () => {
    expect(appErrors([announcer, fieldError])).toEqual([fieldError.text]);
  });

  it("catches an error notice and Next's error page, and lets a done notice pass", () => {
    expect(appErrors([doneNotice, errorNotice, nextErrorPage])).toEqual([
      errorNotice.text,
      nextErrorPage.text,
    ]);
  });
});
