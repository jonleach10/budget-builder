import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { IntentLink, prefetchFor } from "./intent-link";

describe("prefetchFor", () => {
  it("fetches nothing until the owner reaches for the link", () => {
    // Screens have no loading shell, so Next's default (null) would fetch only
    // the route's shape, a request through the proxy for every link in view.
    expect(prefetchFor(false)).toBe(false);
  });

  it("then fetches the whole page, data included, so the click is instant", () => {
    expect(prefetchFor(true)).toBe(true);
  });
});

describe("IntentLink", () => {
  it("is a plain link to its address", () => {
    const html = renderToStaticMarkup(
      createElement(
        IntentLink,
        { href: "/?month=2026-11&view=us", "aria-label": "Previous month" },
        "Previous",
      ),
    );

    expect(html).toBe(
      '<a aria-label="Previous month" href="/?month=2026-11&amp;view=us">Previous</a>',
    );
  });
});
