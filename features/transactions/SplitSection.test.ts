import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SplitButton, SplitSection } from "./SplitSection";
import type { TransactionLine } from "./transactionsScreenData";

/** Only what these two read of a row. */
function line(extra: Partial<TransactionLine> = {}): TransactionLine {
  return {
    title: "SAMPLE BILL",
    date: "Oct 16",
    type: "spending",
    hidden: false,
    paired: false,
    charge: { postedOn: "2026-10-16", amount: { minor: -798, currency: "USD" } },
    ...extra,
  } as TransactionLine;
}

const SPLIT = line({ type: "split", split: { parts: [] } });

describe("Edit Row's way to a split", () => {
  const render = (row: TransactionLine, unsaved = false) =>
    renderToStaticMarkup(
      createElement(SplitSection, { line: row, unsaved, hintId: "hint", onSplit: () => {} }),
    );

  it("offers to split any payment, and says what that does", () => {
    const html = render(line());

    expect(html).toContain(">Split...</button>");
    expect(html).toContain('aria-describedby="hint"');
    expect(html).toContain("Divide this row into parts");
  });

  it("offers to change the split a row has", () => {
    expect(render(SPLIT)).toMatch(/<button(?![^>]*disabled="")[^>]*>Edit Split\.\.\.<\/button>/);
  });

  it("offers nothing on a payment that was paid back, and says what to do", () => {
    const html = render(line({ isPaidBack: true }));

    expect(html).not.toContain("<button");
    expect(html).toContain("A reimbursement is linked to this payment, so it can&#x27;t be split.");
  });

  it("waits while Edit Row holds changes, because it closes with the split", () => {
    for (const row of [line(), SPLIT]) {
      const html = render(row, true);
      expect(html).toMatch(/<button[^>]*disabled=""/);
      expect(html).toContain("Save or undo your other changes first.");
    }
  });

  it("isn't there on a row that can't be split", () => {
    expect(render(line({ type: "income" }))).toBe("");
    expect(render(line({ hidden: true }))).toBe("");
  });
});

describe("the button on the row itself", () => {
  const render = (row: TransactionLine) =>
    renderToStaticMarkup(createElement(SplitButton, { line: row, onSplit: () => {} }));

  it("is there for a shop that was split before, and on a split row", () => {
    expect(render(line())).toBe("");
    expect(render(line({ shopWasSplit: true }))).toMatch(
      /aria-label="Split SAMPLE BILL from Oct 16"[^>]*>Split\.\.\.</,
    );
    expect(render(SPLIT)).toMatch(/aria-label="Edit Split of SAMPLE BILL"[^>]*>Edit Split\.\.\.</);
  });
});
