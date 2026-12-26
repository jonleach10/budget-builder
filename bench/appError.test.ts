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
const errorPage: ShownMessage = {
  text: "Something Went Wrong",
  errorTone: false,
  errorPage: true,
};

/** Just enough of an Element for readMessages: its text, its classes, and what it holds by CSS selector. */
function element({
  text,
  classes = [],
  holds = [],
}: {
  text: string;
  classes?: string[];
  holds?: string[];
}): Element {
  return {
    textContent: text,
    classList: { contains: (name: string) => classes.includes(name) },
    querySelector: (css: string) => (holds.includes(css) ? ({} as Element) : null),
  } as unknown as Element;
}

describe("readMessages", () => {
  it("reads Next's route announcer as no error: no error tone, no error page", () => {
    // app-router-announcer.js: a div with role=alert, its text the new screen's name.
    expect(readMessages([element({ text: "Budget" })])).toEqual([announcer]);
  });

  it("reads a FieldError as the error tone, from the line inside it", () => {
    expect(readMessages([element({ text: ` ${fieldError.text} `, holds: [".text-ember-glow"] })])).toEqual([
      fieldError,
    ]);
  });

  it("reads an alert that holds the page's heading as an error page, as app/error.tsx has no error tone", () => {
    expect(readMessages([element({ text: errorPage.text, holds: ["h1"] })])).toEqual([
      errorPage,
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

  it("catches an error notice and an error page, and lets a done notice pass", () => {
    expect(appErrors([doneNotice, errorNotice, errorPage])).toEqual([
      errorNotice.text,
      errorPage.text,
    ]);
  });
});
