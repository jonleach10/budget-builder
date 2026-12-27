import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ACCOUNTS, CATEGORIES } from "@/features/budget/__fixtures__/screenTables";
import { VIEWS, viewsFor, type BudgetView } from "@/features/budget/screenParams";
import { ROWS, TODAY } from "./__fixtures__/recurringTables";
import type { RecurringRow } from "./detectRecurring";
import { RecurringViews } from "./RecurringScreen";
import { buildRecurringScreens } from "./recurringScreenData";

/** The address the browser shows, or null outside the router (the server's view stands). */
const address = vi.hoisted(() => ({ search: null as URLSearchParams | null }));

vi.mock("next/navigation", () => ({ useSearchParams: () => address.search }));

afterEach(() => {
  address.search = null;
});

const US_ONLY = viewsFor("us-only");

function draw(view: BudgetView, views = VIEWS as readonly BudgetView[], rows: readonly RecurringRow[] = ROWS) {
  const screens = buildRecurringScreens(
    { rows, accounts: ACCOUNTS, categories: CATEGORIES, today: TODAY },
    views,
  );
  return renderToStaticMarkup(createElement(RecurringViews, { view, page: { views, screens } }));
}

/** The words as they're read, with a bar where one element ends and another starts. */
const wordsIn = (html: string) =>
  html
    .replace(/<[^>]+>/g, "|")
    .replace(/&#x27;/g, "'")
    .replace(/\|+/g, "|");

describe("the Recurring page", () => {
  it("says what a year costs, and why it's an estimate", () => {
    const words = wordsIn(draw("us"));

    expect(words).toContain("|6 recurring charges|, about |$24,669.39| a year.|");
    expect(words).toContain(
      "|1 amount varies, so the total is an estimate. 1 charge has no type yet, so it isn't counted. 1 stopped charge isn't counted.|",
    );
    expect(words).toContain("|Monthly|5|Yearly|1|Needs a Look|2|");
    expect(wordsIn(draw("germany"))).toContain("|2 recurring charges|, |€14,075.88| a year.|");
  });

  it("lists each charge in a table for a laptop, under its group", () => {
    const words = wordsIn(draw("us"));

    expect(words).toContain("|Charge|Repeats|Category|Last Charge|Next Expected|Yearly Cost|Needs a Look|2|");
    expect(words).toContain(
      "|SAMPLE GYM CLUB|Expected Nov 20, not charged|Monthly|Sandbox Checking · Ending 1111|Health|$42.00|Oct 20|Nov 20|$504.00|",
    );
    expect(words).toContain(
      "|SAMPLE POWER CO|Monthly|Sandbox Checking · Ending 1111|Housing|$101.20|Dec 5|Jan 5, 2027|about $1,077.51|Amount varies|",
    );
    expect(words).toContain("|$9.00|Nov 8|Not imported yet|Due Dec 8|$108.00|");
    expect(words).toContain("|Needs Review|$2.99|Dec 12|Jan 12, 2027|$35.88|Not in the total|");
    expect(words).toContain("|Stopped|1 · No recent charge, so not in the total.|");
    expect(words).toContain("|No charge since Sep 14|Monthly|Sandbox Card · Ending 2222|Groceries|$64.00|Sep 14|-|-|");
  });

  it("lists each charge in a card for a phone, with the same facts", () => {
    const words = wordsIn(draw("us"));

    expect(words).toContain(
      "|Streaming|SAMPLE STREAM|$167.88|Monthly · Sandbox Card · Ending 2222 · Entertainment|Last $13.99, Dec 9 · Next Jan 9, 2027|Price went from $11.99 to $13.99, up $2.00|",
    );
    expect(words).toContain("|SAMPLE CLOUD STORAGE|$35.88|Monthly · Sandbox Card · Ending 2222 · |Needs Review|");
  });

  it("links a charge's name to Transactions, and one that needs review to the inbox", () => {
    const html = draw("us");

    expect(html).toMatch(
      /<a[^>]*href="\/transactions\?month=2026-12&amp;account=acct-checking&amp;type=spending&amp;category=cat-housing"[^>]*>Rent<\/a>/,
    );
    // Once in the table, and once in its card.
    expect(html.match(/<a[^>]*href="\/review"[^>]*>Needs Review<\/a>/g)).toHaveLength(2);
  });

  it("gives every flag an icon beside its words, and an arrow that points the right way", () => {
    const html = draw("us");

    expect(html).toMatch(/lucide-triangle-alert[^>]*>.*?<\/svg><span>Expected Nov 20, not charged</);
    expect(html).toMatch(/lucide-trending-up[^>]*>.*?<\/svg><span>Price went from \$11\.99/);
    expect(html).toMatch(/lucide-circle-minus[^>]*>.*?<\/svg><span>No charge since Sep 14</);
    expect(html).not.toContain("lucide-trending-down");
  });

  it("shows euros under the USD in Combined", () => {
    const words = wordsIn(draw("combined"));

    expect(words).toContain("|€22.99|Dec 4|Jan 4, 2027|$299.28|€275.88|");
    expect(words).toContain("Euro charges are added in USD at the rate saved with each charge.");
  });

  it("links each view to its own address, with no month, and follows Back", () => {
    for (const view of VIEWS) expect(draw("us")).toContain(`href="/recurring?view=${view}"`);
    expect(draw("us")).not.toContain("/recurring?month");

    address.search = new URLSearchParams({ view: "germany" });
    expect(wordsIn(draw("us"))).toContain("|2 recurring charges|");
  });

  it("names nothing German with US Only, and has no view to switch to", () => {
    const html = draw("us", US_ONLY, ROWS.filter(({ account_id }) => account_id !== "acct-giro"));

    expect(wordsIn(html)).toContain("|6 recurring charges|");
    expect(html).not.toContain('aria-label="Budget view"');
    expect(wordsIn(html)).not.toMatch(/German|Combined|Euro\b|EUR|€/);
  });

  it("says how a charge gets on the list when there's none, with no figures", () => {
    const html = draw("us", VIEWS, []);

    expect(wordsIn(html)).toContain(
      "|No Recurring Charges Yet|A monthly charge shows here after its third charge, and a yearly one after its second. Import more statements to find them.|Go to Import|",
    );
    expect(html).not.toContain("<table");
    expect(html).toContain('aria-label="Budget view"');
  });

  it("says when it can't be loaded, and never that there are none", () => {
    const words = wordsIn(
      renderToStaticMarkup(createElement(RecurringViews, { view: "us", page: { views: VIEWS, screens: null } })),
    );

    expect(words).toContain("Your recurring charges can't be loaded. Reload the page to try again.");
    expect(words).not.toMatch(/No Recurring|a year/);
  });
});
