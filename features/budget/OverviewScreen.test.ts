import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { SavingsTrend } from "@/features/savings/savingsChart";
import { layoutLineChart, sideBySide } from "./lineChartLayout";
import { OverviewScreen } from "./OverviewScreen";
import type {
  OverviewScreenData,
  ReadyOverview,
} from "./overviewScreenData";
import { type BudgetView, VIEWS, viewsFor } from "./screenParams";
import type { SinceLastMonth } from "./sinceLastMonth";
import { TrendCard, TrendMonths, TrendTable } from "./TrendCard";

vi.mock("@/features/auth/requireSession", () => ({
  requireSession: vi.fn(),
  serverClient: vi.fn(),
}));

const TREND = layoutLineChart({
  columns: [
    { name: "September 2026", short: "Sep" },
    { name: "October 2026", short: "Oct" },
  ],
  series: [
    { key: "income", label: "Income", color: "chart-1", values: [900000, 985000] },
    {
      key: "spending",
      label: "Spending",
      color: "chart-2",
      values: [720000, 300000],
    },
  ],
  currency: "USD",
});

const SAVINGS_TREND: SavingsTrend = {
  note: "Savings shows month-end balances. Brokerage shows money moved in since September 1, 2026, not market value.",
  layout: layoutLineChart({
    columns: [
      { name: "September 2026", short: "Sep" },
      { name: "October 2026", short: "Oct" },
    ],
    series: [
      { key: "savings", label: "Savings", color: "chart-3", values: [710000, 820000] },
      {
        key: "brokerage",
        label: "Brokerage",
        color: "chart-5",
        values: [100000, 200000],
        dashed: true,
        signed: true,
      },
    ],
    currency: "USD",
  }),
};

function ready(extra: Partial<ReadyOverview> = {}): ReadyOverview {
  return {
    status: "ready",
    subtitle: "Amounts are in USD.",
    review: "2 rows need review and aren't in the budget totals.",
    reviewHref: "/review",
    budgeted: "$7,700.00",
    spent: "$7,434.61",
    remaining: "$265.39",
    over: false,
    budgetStatus: "Under budget",
    used: { percent: 97, label: "97% of the budget used" },
    income: "$9,850.00",
    incomeHint: null,
    netSaved: "$2,415.39",
    moneySaved: "$1,000.00",
    moneySavedNote: null,
    savings: { value: "$8,009.36", hasBalance: true, hint: "As of Oct 27", enterHref: null },
    sinceLastMonth: null,
    trend: TREND,
    savingsTrend: SAVINGS_TREND,
    ...extra,
  };
}

function render(
  screen: OverviewScreenData | null,
  views: readonly BudgetView[] = VIEWS,
) {
  return renderToStaticMarkup(
    createElement(OverviewScreen, {
      params: { month: "2026-10", view: "us" },
      views,
      screen,
    }),
  );
}

describe("OverviewScreen", () => {
  it("offers US, Germany and Combined for US and Germany", () => {
    const html = render(ready());

    expect(html).toContain('aria-label="Budget view"');
    expect(html).toContain(">Germany</a>");
    expect(html).toContain(">Combined</a>");
  });

  it("has no view switcher for US Only, and keeps the month control", () => {
    const html = render(ready(), viewsFor("us-only"));

    expect(html).not.toContain('aria-label="Budget view"');
    expect(html).not.toMatch(/Germany|Combined/);
    expect(html).toContain('href="/?month=2026-09&amp;view=us"');
  });

  it("shows the month's figures", () => {
    const html = render(ready());

    for (const text of [
      "Budgeted",
      "$7,700.00",
      "Spent",
      "$7,434.61",
      "Remaining",
      "$265.39",
      "Income",
      "$9,850.00",
      "Net Saved",
      "$2,415.39",
      "Money Saved",
      "$1,000.00",
    ]) {
      expect(html).toContain(text);
    }
  });

  it("says what Money Saved adds up", () => {
    expect(render(ready())).toMatch(
      /Money Saved<.*>\$1,000\.00<.*>Brokerage plus the change in savings accounts<.*>Savings Balance</,
    );
  });

  it("says under Money Saved how far an account's rows go, only when there's something to say", () => {
    const moneySavedNote = "Chase Savings has no rows after Oct 27.";

    expect(render(ready({ moneySavedNote }))).toMatch(
      /Brokerage plus the change in savings accounts<.*>Chase Savings has no rows after Oct 27\.<.*>Savings Balance</,
    );
    expect(render(ready())).not.toContain("no rows after");
  });

  it("shows the savings chart when there is one", () => {
    expect(render(ready())).toContain(">Savings and Brokerage<");
    expect(render(ready({ savingsTrend: null }))).not.toContain("Savings and Brokerage");
  });

  it("shows the savings balance with its date, as the fourth tile, and no link", () => {
    const html = render(ready());

    expect(html).toMatch(/Money Saved<.*>Savings Balance<.*>\$8,009\.36<.*>As of Oct 27</);
    expect(html).not.toContain('href="/settings"');
  });

  it("says there's no savings balance yet, and links to Settings", () => {
    const savings = {
      value: "No balance yet",
      hasBalance: false,
      hint: null,
      enterHref: "/settings",
    };

    const html = render(ready({ savings }));

    expect(html).toContain('<span class="text-muted-foreground">No balance yet</span>');
    expect(html).toMatch(/<a[^>]*href="\/settings"[^>]*>Enter a balance in Settings<\/a>/);
    expect(html).not.toContain("As of");
  });

  it("shows a balance that leaves a country out with what it says, and the link", () => {
    const savings = {
      value: "$8,009.36",
      hasBalance: true,
      hint: "US only, as of Oct 27. Germany has no balance yet.",
      enterHref: "/settings",
    };

    const html = render(ready({ savings }));

    expect(html).toContain("$8,009.36");
    expect(html).toContain("US only, as of Oct 27. Germany has no balance yet.");
    expect(html).toContain(">Enter a balance in Settings</a>");
  });

  it("names the meter for screen readers", () => {
    expect(render(ready())).toContain(
      'role="img" aria-label="97% of the budget used"',
    );
  });

  it("marks an overspent budget with an icon and the sign", () => {
    const html = render(
      ready({
        remaining: "-$100.00",
        over: true,
        budgetStatus: "Over budget",
      }),
    );

    expect(html).toContain("lucide-triangle-alert");
    expect(html).toContain("-$100.00");
    expect(html).toContain("Over budget");
  });

  it("shows the trend", () => {
    const html = render(ready());

    expect(html).toContain("12-Month Trend");
    expect(html).toContain("Income and Spending");
    expect(html).toContain("Show Table");
    expect(html).toContain("<polyline");
  });

  it("explains itself before the first import, with no figures", () => {
    const html = render({
      status: "empty",
      subtitle: "Amounts are in USD.",
      title: "No Statements Imported Yet",
      text: "Spending, income and the 12-month trend appear after the first import.",
    });

    expect(html).toContain("No Statements Imported Yet");
    expect(html).not.toContain("Net Saved");
  });

  it("says under Income what's left over from reimbursements, only when there is some", () => {
    const incomeHint = "Includes $65.00 left over from reimbursements";

    expect(render(ready({ incomeHint }))).toContain(incomeHint);
    expect(render(ready())).not.toContain("left over");
  });

  it("says Combined has no rate, with no figures", () => {
    const html = render({
      status: "no-rate",
      subtitle: "Amounts are in USD.",
      message: "Combined figures need a saved EUR rate for October 2026.",
    });

    expect(html).toContain("Combined figures need a saved EUR rate");
    expect(html).not.toContain("Net Saved");
    expect(html).not.toContain("<polyline");
  });

  it("says so when the month can't be loaded", () => {
    expect(render(null)).toContain("This month can&#x27;t be loaded.");
  });

  it("links the needs-review count to the Review inbox", () => {
    expect(render(ready())).toMatch(
      /<a[^>]*href="\/review"[^>]*>2 rows need review and aren&#x27;t in the budget totals\.<\/a>/,
    );
  });

  it("links to itself, keeping the month and view", () => {
    expect(render(ready())).toContain('href="/?month=2026-09&amp;view=us"');
  });
});

describe("Since Last Month", () => {
  const CARD: SinceLastMonth = {
    comparedWith: "Combined, compared with September 2026",
    change: {
      soFar: "October isn't over.",
      amount: "-$880.00",
      caption: "Spent so far is lower.",
      lines: [
        { label: "Germany spending", caption: "Priced at September's average rate", amount: "-$880.00", isZero: false },
        { label: "Currency effect", caption: null, amount: "$0.00", isZero: true },
      ],
      leftOut: "No US spending is counted.",
      hint: "The euro cost fewer dollars.",
    },
    message: null,
    review: "2 rows in September need review.",
  };
  const cardIn = (screen: ReadyOverview) => {
    const html = render(screen);
    return html.slice(html.indexOf('aria-label="Since last month"'), html.indexOf('aria-label="12-month trend"'));
  };

  it("is between the month's figures and the trend", () => {
    const html = render(ready({ sinceLastMonth: CARD }));
    const places = ["Month summary", "Since last month", "12-month trend"].map((name) =>
      html.indexOf(`aria-label="${name}"`),
    );

    expect(places).not.toContain(-1);
    expect(places).toEqual([...places].sort((a, b) => a - b));
  });

  it("leads with the month in progress, and says the rest in order", () => {
    const texts = [...cardIn(ready({ sinceLastMonth: CARD })).matchAll(/>([^<]+)</g)].map(([, text]) =>
      text.replaceAll("&#x27;", "'"),
    );

    expect(texts).toEqual([
      "Since Last Month",
      "Combined, compared with September 2026",
      "October isn't over.",
      "-$880.00",
      "Spent so far is lower.",
      "Germany spending",
      "Priced at September's average rate",
      "-$880.00",
      "Currency effect",
      "$0.00",
      "No US spending is counted.",
      "The euro cost fewer dollars.",
      "2 rows in September need review.",
    ]);
  });

  it("mutes a line of $0.00, and colors no amount", () => {
    const html = cardIn(ready({ sinceLastMonth: CARD }));

    expect(html).toMatch(/tabular-nums text-muted-foreground">\$0\.00</);
    expect(html).toMatch(/tabular-nums text-moon-mist">-\$880\.00</);
    expect(html).not.toMatch(/text-ember|text-deep-teal/);
  });

  it("shows only the message when there's nothing to compare", () => {
    const message = "No spending is counted in September.";
    const html = cardIn(ready({ sinceLastMonth: { ...CARD, change: null, message, review: null } }));

    expect(html).toContain(message);
    expect(html).not.toMatch(/\$|<ul/);
  });

  it("isn't there without a comparison", () => {
    expect(render(ready())).not.toMatch(/since last month/i);
  });
});

describe("TrendCard", () => {
  const html = renderToStaticMarkup(createElement(TrendCard, { layout: TREND, savings: null }));

  it("draws the lines with the chart tokens", () => {
    expect(html).toContain("stroke-chart-1");
    expect(html).toContain("stroke-chart-2");
  });

  it("has a legend and end labels", () => {
    expect(html.match(/>Income</g)).toHaveLength(2);
    expect(html.match(/>Spending</g)).toHaveLength(2);
  });

  it("keeps only the legend when the end labels are dropped", () => {
    const legendOnly = renderToStaticMarkup(
      createElement(TrendCard, { layout: { ...TREND, endLabels: [] }, savings: null }),
    );

    expect(legendOnly.match(/>Income</g)).toHaveLength(1);
    expect(legendOnly.match(/>Spending</g)).toHaveLength(1);
  });

  it("makes every month a button that names its figures", () => {
    expect(html).toContain(
      'aria-label="October 2026: income $9,850.00, spending $3,000.00"',
    );
  });
});

describe("TrendCard with savings", () => {
  const html = renderToStaticMarkup(
    createElement(TrendCard, { layout: TREND, savings: SAVINGS_TREND }),
  );
  const second = html.slice(html.indexOf(">Savings and Brokerage<"));

  it("draws the second chart under the first, with its note under its title", () => {
    expect(html.indexOf(">Income and Spending<")).toBeLessThan(html.indexOf(">Savings and Brokerage<"));
    expect(second).toContain(SAVINGS_TREND.note);
    expect(second).toContain('aria-label="October 2026: savings $8,200.00, brokerage +$2,000.00"');
  });

  it("dashes the Brokerage line and its legend key, so it isn't told by color alone", () => {
    expect(html.match(/stroke-dasharray/g)).toHaveLength(1);
    expect(second).toMatch(/<polyline[^>]*stroke-dasharray="8 5"[^>]*stroke-chart-5/);
    expect(second).toMatch(/border-dashed border-chart-5[^>]*><\/span>Brokerage/);
  });

  it("has no second chart, and no trace of one, without savings", () => {
    const alone = renderToStaticMarkup(createElement(TrendCard, { layout: TREND, savings: null }));

    expect(alone).not.toMatch(/Savings|Brokerage|dashed/);
  });
});

describe("TrendTable with savings", () => {
  it("holds all four lines' figures, in one row for each month", () => {
    const html = renderToStaticMarkup(
      createElement(TrendTable, { layout: sideBySide(TREND, SAVINGS_TREND.layout) }),
    );
    const cells = html
      .split("<tr")
      .slice(1)
      .map((row) => [...row.matchAll(/<t[hd][^>]*>([^<]+)</g)].map(([, text]) => text));

    expect(cells).toEqual([
      ["Month", "Income", "Spending", "Savings", "Brokerage"],
      ["September 2026", "$9,000.00", "$7,200.00", "$7,100.00", "+$1,000.00"],
      ["October 2026", "$9,850.00", "$3,000.00", "$8,200.00", "+$2,000.00"],
    ]);
  });
});

describe("TrendMonths", () => {
  it("holds the same figures on a phone, each beside its line's name", () => {
    const html = renderToStaticMarkup(
      createElement(TrendMonths, {
        layout: sideBySide(TREND, SAVINGS_TREND.layout),
        caption: "Income, Spending, Savings and Brokerage by month",
      }),
    );
    const texts = html
      .split("<li")
      .slice(1)
      .map((month) => [...month.matchAll(/>([^<]+)</g)].map(([, text]) => text));

    expect(texts).toEqual([
      ["September 2026", "Income", "$9,000.00", "Spending", "$7,200.00", "Savings", "$7,100.00", "Brokerage", "+$1,000.00"],
      ["October 2026", "Income", "$9,850.00", "Spending", "$3,000.00", "Savings", "$8,200.00", "Brokerage", "+$2,000.00"],
    ]);
    expect(html).toContain('aria-label="Income, Spending, Savings and Brokerage by month"');
  });
});

describe("TrendTable", () => {
  const html = renderToStaticMarkup(
    createElement(TrendTable, { layout: TREND }),
  );

  it("holds the same figures as the chart", () => {
    for (const text of [
      "September 2026",
      "$9,000.00",
      "$7,200.00",
      "October 2026",
      "$9,850.00",
      "$3,000.00",
    ]) {
      expect(html).toContain(text);
    }
  });

  it("uses a real table with column and row headers", () => {
    expect(html).toContain('<th scope="col"');
    expect(html).toContain('<th scope="row"');
  });
});
