import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { autoShare, type AutoShare, type ShareRow } from "./autoShare";
import { withRuleChange } from "./optimisticRules";
import { rulesScreen, type RuleRow } from "./rules";
import { RulesScreen, type RulesActions } from "./RulesScreen";

const ACTIONS: RulesActions = {
  addRule: vi.fn(),
  editRule: vi.fn(),
  moveRule: vi.fn(),
  deleteRule: vi.fn(),
};

const TEXT_RULE: RuleRow = {
  id: "text-1",
  match_on: "descriptionStartsWith",
  value: "CORNER MARKET",
  position: 0,
  type: null,
  category_id: "cat-groceries",
};

const ID_RULE: RuleRow = {
  id: "id-1",
  match_on: "ppdId",
  value: "000111222",
  position: 7,
  type: "income",
  category_id: null,
};

const CATEGORIES = [{ id: "cat-groceries", name: "Groceries" }];

function render(rows: readonly RuleRow[] | null): string {
  const data = rows === null ? null : rulesScreen(rows, CATEGORIES);
  return renderToStaticMarkup(createElement(RulesScreen, { data, actions: ACTIONS }));
}

const FUTURE_IMPORTS =
  "Rules apply to future imports. To sort rows already in review, add a rule from the Review Inbox.";

describe("RulesScreen", () => {
  it("shows ID rules before text rules, whatever their positions", () => {
    const html = render([TEXT_RULE, ID_RULE]);

    expect(html.indexOf("ID Rules")).toBeGreaterThan(-1);
    expect(html.indexOf("ID Rules")).toBeLessThan(html.indexOf("Text Rules"));
    expect(html.indexOf(ID_RULE.value)).toBeLessThan(
      html.indexOf(TEXT_RULE.value),
    );
  });

  it("shows a rule still being added with every button unavailable", () => {
    // What the optimistic list holds while Add Rule waits for the server.
    const data = withRuleChange(rulesScreen([TEXT_RULE], CATEGORIES), {
      kind: "add",
      form: { matchOn: "descriptionContains", value: "PAYROLL", type: "income", categoryId: "" },
    });
    const html = renderToStaticMarkup(createElement(RulesScreen, { data, actions: ACTIONS }));

    for (const label of ["Move PAYROLL up", "Move PAYROLL down", "Delete PAYROLL"]) {
      expect(html).toMatch(new RegExp(`aria-label="${label}" disabled=""`));
    }
    expect(html).toMatch(/aria-label="Move CORNER MARKET down"(?! disabled)/);
    expect(html).not.toMatch(/aria-label="Delete CORNER MARKET" disabled=""/);
    expect(html.match(/<button[^>]*disabled=""[^>]*>Edit<\/button>/g)).toHaveLength(2);
  });

  it("shows what a rule matches, its value and what it gives", () => {
    const html = render([TEXT_RULE]);

    for (const text of ["Starts With", "CORNER MARKET", "Spending", "Groceries"]) {
      expect(html).toContain(text);
    }
  });

  it("uses a real table with column headers", () => {
    const html = render([TEXT_RULE]);

    for (const column of ["Match", "Value", "Gives", "Actions"]) {
      expect(html).toContain(`>${column}</th>`);
    }
  });

  it("gives every icon button a name, on the table and the phone cards", () => {
    const html = render([TEXT_RULE]);

    expect(html.match(/aria-label="Delete CORNER MARKET"/g)).toHaveLength(2);
    expect(html.match(/aria-label="Move CORNER MARKET up"/g)).toHaveLength(2);
    expect(html.match(/aria-label="Move CORNER MARKET down"/g)).toHaveLength(2);
  });

  it("says the first match wins and a rule with no category means review", () => {
    const html = render([TEXT_RULE]);

    expect(html).toContain(
      "The first match wins. If it has no category, the row goes to review.",
    );
    expect(html).not.toContain("a lower rule can give one");
  });

  it("says rules apply to future imports", () => {
    expect(render([TEXT_RULE])).toContain(FUTURE_IMPORTS);
  });

  it("explains where rules come from when there are none", () => {
    const html = render([]);

    expect(html).toContain("No Rules Yet");
    expect(html).toContain("correcting a row in the review inbox");
    expect(html).toContain(FUTURE_IMPORTS);
  });

  it("shows one main action at a time when there are no rules", () => {
    expect(render([]).match(/>Add Rule</g)).toHaveLength(1);
  });

  it("doesn't claim there are no rules when the read failed", () => {
    const html = render(null);

    expect(html).toContain("The rules can&#x27;t be loaded.");
    expect(html).not.toContain("No Rules Yet");
  });
});

function shareRows(
  count: number,
  posted_on: string,
  category_source: ShareRow["category_source"],
): ShareRow[] {
  return Array.from({ length: count }, () => ({
    posted_on,
    type: "spending" as const,
    category_source,
  }));
}

// November 2026 so far: 36 of 46 rows sorted. October: 3 of 4. The rest are empty.
const SHARE = autoShare(
  [
    ...shareRows(25, "2026-11-04", "rule"),
    ...shareRows(8, "2026-11-05", "history"),
    ...shareRows(3, "2026-11-06", "bank-type"),
    ...shareRows(10, "2026-11-07", "manual"),
    ...shareRows(3, "2026-10-04", "rule"),
    ...shareRows(1, "2026-10-05", "manual"),
  ],
  "2026-11",
);

function renderShare(
  share: AutoShare | null,
  rules: readonly RuleRow[] = [TEXT_RULE],
): string {
  const data = rulesScreen(rules, CATEGORIES, share);
  return renderToStaticMarkup(createElement(RulesScreen, { data, actions: ACTIONS }));
}

/** The text of the table row that starts with the month's name. */
function tableRow(html: string, month: string): string {
  const row = html.match(new RegExp(`<tr[^>]*><td[^>]*>${month}.*?</tr>`));
  return row === null ? "" : row[0];
}

describe("RulesScreen, Sorted Automatically", () => {
  it("comes last, after the rule lists", () => {
    const html = renderShare(SHARE);

    expect(html.indexOf("Sorted Automatically")).toBeGreaterThan(
      html.indexOf("Text Rules"),
    );
  });

  it("shows the current month's share and its split by source", () => {
    const html = renderShare(SHARE);

    expect(html).toContain("78%");
    expect(html).toContain("36 of 46 rows so far");
    for (const key of ["Rule", "Past Category", "Bank Type", "Chosen by You"]) {
      expect(html).toContain(`${key}</span>`);
    }
    expect(html).toContain(
      'aria-label="November 2026: rule 54%, past category 17%, bank type 7%, chosen by you 22%"',
    );
  });

  it("never says history", () => {
    expect(renderShare(SHARE)).not.toMatch(/history/i);
  });

  it("lists the 12 months newest first, in a table with column headers", () => {
    const html = renderShare(SHARE);

    for (const column of ["Month", "Sorted", "Rule", "Past Category", "Bank Type", "Rows Counted"]) {
      expect(html).toContain(`>${column}</th>`);
    }
    const months = [
      "November 2026",
      "October 2026",
      "September 2026",
      "December 2025",
    ].map((month) => html.indexOf(`>${month}`, html.indexOf("Last 12 Months")));
    expect(months.every((at) => at > -1)).toBe(true);
    expect([...months].sort((a, b) => a - b)).toEqual(months);
    expect(tableRow(html, "October 2026")).toContain(">75%<");
    expect(tableRow(html, "November 2026")).toContain("so far");
  });

  it("says an empty month has nothing to count, with no 0%", () => {
    const row = tableRow(renderShare(SHARE), "September 2026");

    expect(row).toContain("Nothing to count. No Spending rows have a category.");
    expect(row).not.toContain("%");
  });

  it("says the current month has nothing to count yet", () => {
    const share = autoShare(shareRows(2, "2026-10-04", "rule"), "2026-11");
    const html = renderShare(share);

    expect(html).toContain("Nothing to count yet");
    expect(html).toContain("No Spending rows posted in November 2026 have a category yet.");
    expect(tableRow(html, "November 2026")).toContain(
      "Nothing to count yet. No Spending rows have a category yet.",
    );
    expect(html).not.toContain('role="img"');
  });

  it("hides the table when no month has anything to count", () => {
    const html = renderShare(autoShare([], "2026-11"));

    expect(html).toContain(
      "No Spending rows from the last 12 months have a category. The share shows here once they do.",
    );
    expect(html).not.toContain("Last 12 Months");
  });

  it("lists the months on a phone with each month's rows and parts", () => {
    const html = renderShare(SHARE);

    expect(html).toContain("46 rows so far");
    expect(html).toContain("4 rows");
    expect(html).toContain("Rule 75% · Past Category 0% · Bank Type 0%");
  });

  it("shows under No Rules Yet too, since a past category or the bank type sorts rows without rules", () => {
    const html = renderShare(SHARE, []);

    expect(html.indexOf("Sorted Automatically")).toBeGreaterThan(
      html.indexOf("No Rules Yet"),
    );
  });

  it("keeps the rules when the share can't be loaded", () => {
    const html = renderShare(null);

    expect(html).toContain("CORNER MARKET");
    expect(html).toContain("The share can&#x27;t be loaded. Reload the page to try again.");
  });
});
