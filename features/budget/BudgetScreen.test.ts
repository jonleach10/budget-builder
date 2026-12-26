import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BudgetScreen, TransactionList, TransactionTable } from "./BudgetScreen";
import type {
  BudgetLine,
  BudgetScreenData,
  ReadyBudgetScreen,
  TransactionLine,
} from "./budgetScreenData";
import { type BudgetView, VIEWS, viewsFor } from "./screenParams";

vi.mock("@/features/auth/requireSession", () => ({
  requireSession: vi.fn(),
  serverClient: vi.fn(),
}));

const action = vi.hoisted(() => ({ pending: false }));

vi.mock("@/hooks/use-server-action", () => ({
  useServerAction: () => ({ pending: action.pending, run: vi.fn() }),
}));

afterEach(() => {
  action.pending = false;
});

const GROCERIES: BudgetLine = {
  categoryId: "cat-groceries",
  name: "Groceries",
  amountInput: "450.00",
  budgeted: "$450.00",
  spent: "$500.00",
  remaining: "-$50.00",
  over: true,
  used: { percent: 100, label: "111% used" },
  figures: { budgeted: 45000, spent: 50000 },
  transactions: [],
};

const DINING: BudgetLine = {
  categoryId: "cat-dining",
  name: "Dining",
  amountInput: "",
  budgeted: "$0.00",
  spent: "$0.00",
  remaining: "$0.00",
  over: false,
  used: { percent: 0, label: "0% used" },
  figures: { budgeted: 0, spent: 0 },
  transactions: [],
};

function ready(extra: Partial<ReadyBudgetScreen> = {}): ReadyBudgetScreen {
  return {
    status: "ready",
    subtitle: "Amounts are in USD. Changes apply to October 2026 only.",
    review: "2 rows need review and aren't in the budget totals.",
    reviewHref: "/review",
    country: "US",
    currency: "USD",
    setup: { kind: "has-amounts" },
    lines: [GROCERIES, DINING],
    totals: {
      budgeted: "$450.00",
      spent: "$500.00",
      remaining: "-$50.00",
      over: true,
    },
    noTransactions: "No transactions in this category for October 2026.",
    ...extra,
  };
}

function render(
  screen: BudgetScreenData | null,
  view: BudgetView = "us",
  views: readonly BudgetView[] = VIEWS,
) {
  return renderToStaticMarkup(
    createElement(BudgetScreen, {
      params: { month: "2026-10", view },
      views,
      screen,
    }),
  );
}

describe("BudgetScreen", () => {
  it("offers US, Germany and Combined for US and Germany", () => {
    const html = render(ready());

    expect(html).toContain('aria-label="Budget view"');
    expect(html).toContain('href="/budget?month=2026-10&amp;view=germany"');
    expect(html).toContain('href="/budget?month=2026-10&amp;view=combined"');
  });

  it("has no view switcher for US Only, and keeps the month control", () => {
    const html = render(ready(), "us", viewsFor("us-only"));

    expect(html).not.toContain('aria-label="Budget view"');
    expect(html).not.toMatch(/Germany|Combined/);
    expect(html).toContain('aria-label="Previous month"');
  });

  it("uses real tables with a caption, for screen readers", () => {
    const html = render(ready());

    expect(html).toContain("<table");
    expect(html).toContain(
      "<caption class=\"sr-only\">Budgeted, spent and remaining by category</caption>",
    );
  });

  it("gives each category a button that reports whether it's open, in both layouts", () => {
    const html = render(ready());
    const buttons = html.match(
      /aria-expanded="false" aria-label="Groceries transactions"/g,
    );

    expect(buttons).toHaveLength(2);
  });

  it("makes the category button at least 44px tall on a phone", () => {
    expect(render(ready())).toMatch(/aria-expanded="false"[^>]*min-h-11/);
  });

  it("has an amount field per category, labeled, with the saved amount", () => {
    const html = render(ready());

    expect(html).toContain('aria-label="Budget for Groceries"');
    expect(html).toContain('value="450.00"');
  });

  it("leaves a category with nothing saved blank", () => {
    expect(render(ready())).toMatch(
      /aria-label="Budget for Dining"[^>]*value=""/,
    );
  });

  it("has one Save Budget button per layout, with the desktop one tied to the form", () => {
    const html = render(ready());

    expect(html.match(/Save Budget/g)).toHaveLength(2);
    expect(html).toContain('form="budget-form"');
  });

  it("makes Combined read-only", () => {
    const html = render(ready({ country: null }), "combined");

    expect(html).not.toContain("<input");
    expect(html).not.toContain("Save Budget");
    expect(html).toContain("$450.00");
  });

  it("marks a negative remaining with an icon and the sign, not color alone", () => {
    const html = render(ready());

    expect(html).toContain("lucide-triangle-alert");
    expect(html).toContain("-$50.00");
  });

  it("links the needs-review count to the Review inbox", () => {
    expect(render(ready())).toMatch(
      /<a[^>]*href="\/review"[^>]*>2 rows need review and aren&#x27;t in the budget totals\.<\/a>/,
    );
  });

  it("shows no link when no rows need review", () => {
    const html = render(
      ready({ review: "No rows need review.", reviewHref: null }),
    );

    expect(html).toContain("No rows need review.");
    expect(html).not.toContain('href="/review"');
  });

  it("shows only the running action as busy", () => {
    action.pending = true;

    const html = render(
      ready({
        setup: {
          kind: "copy",
          from: "2026-09",
          fromLabel: "September 2026",
          title: "No Budget for October 2026",
          text: "Copy the amounts from September 2026, then edit any that change.",
        },
      }),
    );

    expect(html).toContain("Saving...");
    expect(html).not.toContain("Copying...");
    expect(html).toContain("Copy September 2026");
  });

  it("offers the copy, with the button naming the month", () => {
    const html = render(
      ready({
        setup: {
          kind: "copy",
          from: "2026-09",
          fromLabel: "September 2026",
          title: "No Budget for October 2026",
          text: "Copy the amounts from September 2026, then edit any that change.",
        },
      }),
    );

    expect(html).toContain("No Budget for October 2026");
    expect(html).toContain("Copy September 2026");
  });

  it("keeps violet for the copy button when a copy is on offer", () => {
    const html = render(
      ready({
        setup: {
          kind: "copy",
          from: "2026-09",
          fromLabel: "September 2026",
          title: "No Budget for October 2026",
          text: "Copy the amounts from September 2026, then edit any that change.",
        },
      }),
    );

    expect(html.match(/(?<![:\w-])bg-primary(?![/\w-])/g)).toHaveLength(1);
  });

  it("explains the first budget", () => {
    const html = render(
      ready({
        setup: {
          kind: "first",
          title: "Set the October 2026 Budget",
          text: "Amounts are in USD. Leave a category blank to budget nothing for it.",
        },
      }),
    );

    expect(html).toContain("Set the October 2026 Budget");
    expect(html).toContain("Leave a category blank");
  });

  it("says Combined has no rate, with no table", () => {
    const html = render(
      {
        status: "no-rate",
        subtitle: "Amounts are in USD.",
        message: "Combined figures need a saved EUR rate for October 2026.",
      },
      "combined",
    );

    expect(html).toContain("Combined figures need a saved EUR rate");
    expect(html).toContain(
      "The US and Germany views still show their own amounts.",
    );
    expect(html).not.toContain("<table");
  });

  it("says so when the month can't be loaded", () => {
    expect(render(null)).toContain("This month can&#x27;t be loaded.");
  });

  it("keeps the month and view in its links", () => {
    const html = render(ready());

    expect(html).toContain('href="/budget?month=2026-09&amp;view=us"');
    expect(html).toContain('href="/budget?month=2026-11&amp;view=us"');
    expect(html).toContain('href="/budget?month=2026-10&amp;view=combined"');
    expect(html).toMatch(/aria-current="page"[^>]*>US</);
  });

  it("uses no backdrop blur on its tables", () => {
    expect(render(ready())).not.toContain("backdrop-blur");
  });
});

const LABELED: TransactionLine = {
  id: "t1",
  date: "Oct 24",
  title: "Corner shop",
  bankText: "SAMPLE GROCER",
  account: "Card A",
  amount: "-$40.00",
  original: null,
  paidBack: null,
};

const UNLABELED: TransactionLine = {
  ...LABELED,
  id: "t2",
  title: "SAMPLE MARKET",
  bankText: null,
};

const CAPTION = '<div class="text-caption text-muted-foreground">';

describe.each([
  ["table", TransactionTable],
  ["phone list", TransactionList],
] as const)("a category's transactions, in the %s", (_, Rows) => {
  function renderRows(transactions: TransactionLine[]): string {
    return renderToStaticMarkup(
      createElement(Rows, {
        line: { ...GROCERIES, transactions },
        empty: "No transactions in this category for October 2026.",
      }),
    );
  }

  it("shows the label first, with the bank text in a caption under it", () => {
    const html = renderRows([LABELED]);

    expect(html).toContain(`<div>Corner shop</div>${CAPTION}SAMPLE GROCER</div>`);
  });

  it("shows the bank text alone when the row has no label", () => {
    const html = renderRows([UNLABELED]);

    expect(html).toContain("<div>SAMPLE MARKET</div>");
    expect(html).not.toContain(`${CAPTION}SAMPLE`);
  });

  it("says when a row was paid back, with what counts under the bank's amount", () => {
    const html = renderRows([
      {
        ...UNLABELED,
        paidBack: { counted: "$15.00", notes: ["Paid back $25.00 on Nov 3"] },
      },
    ]);

    expect(html).toContain("Paid back $25.00 on Nov 3");
    expect(html).toMatch(/-\$40\.00<\/div><div[^>]*>\$15\.00 counted</);
    expect(renderRows([UNLABELED])).not.toMatch(/Paid back|counted/);
  });
});
