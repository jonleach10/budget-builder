import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ReviewSections } from "./ReviewSections";
import { SECTIONS, type ReviewSection } from "./sections";

/** The address the browser shows, or null outside the router (the server's section stands). */
const address = vi.hoisted(() => ({ search: null as URLSearchParams | null }));

vi.mock("next/navigation", () => ({ useSearchParams: () => address.search }));

afterEach(() => {
  address.search = null;
});

const COUNTS: Record<ReviewSection, number> = {
  merchants: 3,
  "no-merchant": 1,
  transfers: 2,
  duplicates: 0,
  reimbursements: 4,
};

const slot = (section: ReviewSection) =>
  createElement("p", null, `Rows for ${section}.`);

const SLOTS: Record<ReviewSection, ReactNode> = {
  merchants: slot("merchants"),
  "no-merchant": slot("no-merchant"),
  transfers: slot("transfers"),
  duplicates: slot("duplicates"),
  reimbursements: slot("reimbursements"),
};

function render(section: ReviewSection) {
  return renderToStaticMarkup(
    createElement(ReviewSections, { section, counts: COUNTS, slots: SLOTS }),
  );
}

const shownSections = (html: string) =>
  SECTIONS.map(({ value }) => value).filter((value) =>
    html.includes(`Rows for ${value}.`),
  );

describe("ReviewSections", () => {
  it.each(SECTIONS.map(({ value }) => value))(
    "shows only the section the address names, %s, with its tab lit",
    (section) => {
      const html = render(section);

      expect(shownSections(html)).toEqual([section]);
      expect(html.match(/aria-current="page"/g)).toHaveLength(1);
      const label = SECTIONS.find(({ value }) => value === section)?.label;
      expect(html).toMatch(new RegExp(`aria-current="page"[^>]*><span[^>]*>${label}<`));
    },
  );

  it("shows only what takes their place when the page opens with nothing to review", () => {
    const html = renderToStaticMarkup(
      createElement(ReviewSections, {
        empty: createElement("p", null, "Nothing here."),
        section: "merchants",
        counts: COUNTS,
        slots: SLOTS,
      }),
    );

    expect(html).toBe("<p>Nothing here.</p>");
  });

  it("follows the browser's address once it changes, as after Back", () => {
    address.search = new URLSearchParams({ section: "transfers" });

    expect(shownSections(render("merchants"))).toEqual(["transfers"]);
  });

  it("reads the browser's address as the server does: a repeated section is Merchants", () => {
    address.search = new URLSearchParams([
      ["section", "transfers"],
      ["section", "duplicates"],
    ]);

    expect(shownSections(render("merchants"))).toEqual(["merchants"]);
  });

  it("keeps each tab a link to its section's address, with its count", () => {
    const html = render("merchants");

    expect(html).toContain('href="/review"');
    expect(html).toContain('href="/review?section=no-merchant"');
    expect(html).toContain('href="/review?section=transfers"');
    expect(html).toContain('href="/review?section=duplicates"');
    expect(html).toContain('href="/review?section=reimbursements"');
    for (const count of Object.values(COUNTS)) {
      expect(html).toContain(`>${count}</span>`);
    }
  });
});
