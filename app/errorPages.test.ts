import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { type ErrorPageProps, useCrashReport } from "@/features/monitoring/errorPage";
import { useTabTitle } from "@/hooks/use-tab-title";
import ScreenError from "./(app)/error";
import PageNotFound from "./(app)/not-found";
import AppError from "./error";
import GlobalError from "./global-error";

vi.mock("@/features/monitoring/errorPage", () => ({ useCrashReport: vi.fn() }));
vi.mock("@/hooks/use-tab-title", () => ({ useTabTitle: vi.fn() }));

/** What a crash could carry: a message, a stack and a digest, each with made-up bank text. */
const CRASH = Object.assign(new TypeError("SAMPLE REWE Berlin 12.50"), {
  stack: "TypeError: SAMPLE REWE Berlin 12.50\n    at Musterfrau (/a/.next/server/a.js:12:50)",
  digest: "1234567890",
  row: { description: "SAMPLE REWE" },
});
const NEVER_SHOWN = ["SAMPLE", "REWE", "12.50", "TypeError", "Musterfrau", ".next", "1234567890", "digest"];

const draw = (Page: ComponentType<ErrorPageProps>, error: unknown = CRASH) =>
  renderToStaticMarkup(createElement(Page, { error, retry: vi.fn() }));

/** The words on the page, as they're read, without the tab's title. */
function wordsIn(html: string): string {
  return html
    .replace(/<title>.*?<\/title>/g, "")
    .replace(/<[^>]+>/g, "|")
    .replace(/&#x27;/g, "'")
    .replace(/\|+/g, "|")
    .replace(/^\||\|$/g, "");
}

const OUTSIDE_THE_SCREENS =
  "Something Went Wrong|Budget Builder hit an error and can't open. Try again, or come back in a few minutes.|Try Again";

const ERROR_PAGES = [
  [
    "a screen's",
    ScreenError,
    "Something Went Wrong|This page hit an error and can't be shown. Try again, or open another page.|Try Again",
  ],
  ["the plain", AppError, OUTSIDE_THE_SCREENS],
  ["the global", GlobalError, OUTSIDE_THE_SCREENS],
] as const;

describe.each(ERROR_PAGES)("%s error page", (_name, Page, words) => {
  it("says what happened and offers Try Again, and nothing else", () => {
    const html = draw(Page);

    expect(wordsIn(html)).toBe(words);
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html.match(/<button/g)).toHaveLength(1);
  });

  it("holds nothing of the crash, even where it can't be seen", () => {
    for (const text of NEVER_SHOWN) expect(draw(Page), text).not.toContain(text);
  });

  it.each([["text", "SAMPLE REWE"], ["nothing", undefined], ["null", null]])(
    "looks the same when %s was thrown",
    (_thrown, thrown) => {
      expect(draw(Page, thrown)).toBe(draw(Page));
    },
  );

  it("reports the crash it was given", () => {
    vi.mocked(useCrashReport).mockClear();
    draw(Page);

    expect(useCrashReport).toHaveBeenCalledExactlyOnceWith(CRASH);
  });

  it("is read out when it appears", () => {
    expect(draw(Page)).toContain('role="alert"');
  });
});

const TAB = "Something Went Wrong · Budget Builder";

describe("the browser's tab", () => {
  it.each([["a screen's", ScreenError], ["the plain", AppError]])("is named by %s error page", (_name, Page) => {
    vi.mocked(useTabTitle).mockClear();
    draw(Page);

    expect(useTabTitle).toHaveBeenCalledExactlyOnceWith(TAB);
  });

  // This page replaces the document, so no other title is left to compete.
  it("is named by a plain title on the global error page", () => {
    expect(draw(GlobalError)).toContain(`<title>${TAB}</title>`);
  });
});

describe("the global error page", () => {
  const html = draw(GlobalError);

  it("replaces the whole document, and needs none of the app's styles", () => {
    expect(html).toMatch(/^<html lang="en"/);
    expect(html).toContain("<body");
    expect(html).not.toContain("class=");
  });
});

describe("the not-found page", () => {
  const html = renderToStaticMarkup(createElement(PageNotFound));

  it("says there's no such page and links to the Overview, and nothing else", () => {
    expect(wordsIn(html)).toBe(
      "Page Not Found|There's no page at this address. Check the address, or go to the Overview.|Go to Overview",
    );
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html.match(/<a /g)).toHaveLength(1);
    expect(html).toMatch(/<a [^>]*href="\/overview"[^>]*>Go to Overview<\/a>/);
  });
});
