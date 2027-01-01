import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ROW_ACTIONS } from "./__fixtures__/rowEditActions";
import { EditRowFields } from "./EditRow";
import { editFrom, rowForm, shownRow } from "./rowEditForm";
import { rowKey } from "./SplitParts";
import { TransactionsScreen } from "./TransactionsScreen";
import type { TransactionLine } from "./transactionsScreenData";

/** How a split row looks in the list and in Edit Row. Opening it with a click is SPL-03's to check. */

/** The page's URL, as the screen reads it. */
const url = vi.hoisted(() => ({ search: new URLSearchParams() }));

vi.mock("next/navigation", () => ({ useSearchParams: () => url.search }));

beforeEach(() => {
  url.search = new URLSearchParams();
});

const CATEGORIES = [
  { id: "cat-housing", name: "Housing" },
  { id: "cat-dining", name: "Dining" },
];

const SPLIT: TransactionLine = {
  id: "bill",
  date: "Oct 16",
  title: "SAMPLE BILL",
  bankText: null,
  purpose: null,
  bankType: null,
  bankCategory: null,
  accountId: "acc-card",
  account: "US Card",
  type: "split",
  typeLabel: "Split",
  categoryId: null,
  category: null,
  amount: "-$7.98",
  original: null,
  needsReview: false,
  paired: false,
  pairedWith: null,
  moneyIn: false,
  charge: { postedOn: "2026-10-16", amount: { minor: -798, currency: "USD" } },
  links: null,
  split: {
    parts: [
      { id: "p1", name: "Cloud Storage", type: "spending", categoryId: "cat-housing", detail: "Housing", minor: -299, amount: "-$2.99", original: null },
      { id: "p2", name: null, type: "personal", categoryId: null, detail: "Personal, not in the budget", minor: -499, amount: "-$4.99", original: null },
    ],
  },
  hidden: false,
};

const WHOLE: TransactionLine = {
  ...SPLIT,
  id: "coffee",
  title: "SAMPLE COFFEE",
  type: "spending",
  typeLabel: "Spending",
  categoryId: "cat-dining",
  category: "Dining",
  split: undefined,
};

function renderList(lines: TransactionLine[]): string {
  return renderToStaticMarkup(
    createElement(TransactionsScreen, {
      month: "2026-10",
      screen: { lines, accounts: [{ id: "acc-card", name: "US Card" }], categories: CATEGORIES },
      actions: { rows: ROW_ACTIONS, trips: { loadRowsForTrip: vi.fn(), addRowsToTrip: vi.fn() } },
    }),
  );
}

describe("a split row in the list", () => {
  // The server sends the table and the cards, so each thing is there twice.
  it("has a Split badge and Show 2 Parts, closed to start with, on a laptop and a phone", () => {
    const html = renderList([SPLIT]);

    expect(html).toContain("1 row in October 2026.");
    expect(html.match(/>Split<\/span>/g)).toHaveLength(2);
    expect(html).toContain(">2 Parts</span>");
    expect(
      html.match(/<button[^>]*aria-expanded="false"[^>]*aria-label="Show 2 Parts of SAMPLE BILL"/g),
    ).toHaveLength(2);
    expect(html).not.toMatch(/Cloud Storage|Parts of SAMPLE BILL" class="divide/);
  });

  it("opens to its parts when the category in the address finds one, and dims the others", () => {
    url.search = new URLSearchParams("type=spending&category=cat-housing");
    const html = renderList([SPLIT, WHOLE]);

    expect(html).toContain("1 row in October 2026.");
    expect(html.match(/aria-label="Hide 2 Parts of SAMPLE BILL"/g)).toHaveLength(2);
    const lists = html.match(/<ul[^>]*aria-label="Parts of SAMPLE BILL"[\s\S]*?<\/ul>/g) ?? [];
    expect(lists).toHaveLength(2);
    for (const list of lists) {
      const [found, other] = list.split("<li").slice(1);
      expect(found).toMatch(/Cloud Storage[\s\S]*Housing[\s\S]*-\$2\.99/);
      expect(found).not.toContain("opacity-60");
      expect(found).toContain('Cloud Storage<span class="sr-only">, matches the filters</span>');
      expect(other).not.toContain("matches the filters");
      expect(other).toMatch(/No Label[\s\S]*Personal, not in the budget[\s\S]*-\$4\.99/);
      expect(other).toContain("opacity-60");
    }
  });

  it("says when its parts don't add up to it, closed or open, and only then", () => {
    const text = "The parts don&#x27;t add up to this row.";
    const wrong = { ...SPLIT, split: { ...SPLIT.split!, doesntAddUp: true as const } };

    expect(renderList([wrong]).split(text)).toHaveLength(3);
    url.search = new URLSearchParams("type=spending&category=cat-housing");
    expect(renderList([wrong]).split(text)).toHaveLength(3);
    expect(renderList([SPLIT, WHOLE])).not.toContain(text);
  });

  it("leaves a row that isn't split as it was", () => {
    const html = renderList([WHOLE]);

    expect(html).not.toContain("Parts");
    expect(rowKey(WHOLE)).toBe("coffee");
  });

  it("starts again when a filter finds other parts, so it opens for them", () => {
    const found = (ids?: string[]) => rowKey({ ...SPLIT, split: { parts: [], found: ids } });

    expect(new Set([found(), found(["p1"]), found(["p2"]), found(["p1", "p2"])]).size).toBe(4);
  });
});

describe("Edit Row on a split row", () => {
  const fields = (row: TransactionLine) =>
    renderToStaticMarkup(
      createElement(EditRowFields, {
        line: row,
        form: rowForm(row),
        categories: CATEGORIES,
        trips: "loading",
        fieldId: "edit",
        saving: false,
        unsaved: false,
        onSplit: () => {},
        onChange: () => {},
        onChoose: () => {},
        onLeave: () => {},
      }),
    );

  it("offers no type, category or trip, and says why", () => {
    const html = fields(SPLIT);

    expect(html).not.toContain("<select");
    expect(html).toContain(
      "This row is split into 2 parts. Each part has its own type, category and trip, so the row has none to change.",
    );
    expect(html).toContain(">Label</label>");
    expect(html).toContain("Hide this row from totals");
    expect(fields(WHOLE).match(/<select/g)).toHaveLength(4);
  });

  it("sends a label or hiding alone, on the row as shown", () => {
    const start = rowForm(SPLIT);

    expect(editFrom(start, { ...start, label: "App bill", hidden: true })).toEqual({
      label: "App bill",
      hidden: true,
    });
    expect(shownRow(SPLIT)).toEqual({ type: "split", categoryId: null, paired: false });
  });
});
