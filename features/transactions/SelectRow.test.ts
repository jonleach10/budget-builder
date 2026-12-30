import { createElement, isValidElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { NO_FILTERS } from "./filterTransactions";
import { SelectRow } from "./SelectRow";
import { MonthRows } from "./TransactionsScreen";
import type { TransactionLine } from "./transactionsScreenData";

vi.mock("@/features/auth/requireSession", () => ({
  requireSession: vi.fn(),
  serverClient: vi.fn(),
}));

function line(extra: Partial<TransactionLine> = {}): TransactionLine {
  return {
    id: "t1",
    date: "Oct 28",
    title: "CORNER MARKET",
    bankText: null,
    purpose: null,
    bankType: null,
    bankCategory: null,
    accountId: "acc-card",
    account: "US Card",
    type: "spending",
    typeLabel: "Spending",
    categoryId: "cat-groceries",
    category: "Groceries",
    amount: "-$64.18",
    original: null,
    needsReview: false,
    paired: false,
    pairedWith: null,
    moneyIn: false,
    charge: { postedOn: "2026-10-28", amount: { minor: -6418, currency: "USD" } },
    links: null,
    hidden: false,
    ...extra,
  };
}

/** The table and the cards, as the server sends both. */
const renderRows = (lines: TransactionLine[], selected: string[]) =>
  renderToStaticMarkup(
    createElement(MonthRows, {
      lines,
      empty: null,
      filters: NO_FILTERS,
      onChange: () => {},
      onEdit: () => {},
      onSplit: () => {},
      selectedIds: new Set(selected),
      onSelect: () => {},
    }),
  );

const boxes = (html: string) => html.match(/<input type="checkbox"[^>]*>/g) ?? [];

describe("a row's checkbox", () => {
  it("is on each row, named by its title and date, on a laptop and on a phone", () => {
    const html = renderRows([line()], []);

    expect(boxes(html)).toHaveLength(2);
    for (const box of boxes(html)) {
      expect(box).toContain('aria-label="Select CORNER MARKET from Oct 28"');
      expect(box).not.toMatch(/checked|disabled=/);
    }
  });

  it("is checked on a selected row, which is tinted, and no other", () => {
    const html = renderRows([line(), line({ id: "t2", title: "CAFE ROW" })], ["t2"]);

    expect(boxes(html).map((box) => box.includes('checked=""'))).toEqual([false, true, false, true]);
    expect(html.match(/<(tr|li) class="[^"]*bg-frost-wash/g)).toHaveLength(2);
  });

  it("can't be used on a split row, and says why, even when it was selected before", () => {
    const html = renderRows([line({ type: "split", typeLabel: "Split", category: null })], ["t1"]);

    expect(boxes(html)).toHaveLength(2);
    for (const box of boxes(html)) {
      expect(box).toContain(
        'aria-label="Select CORNER MARKET from Oct 28. It&#x27;s split, and each part has its own trip."',
      );
      expect(box).toContain('disabled=""');
      expect(box).not.toContain("checked");
    }
    expect(html).not.toMatch(/<(tr|li) class="[^"]*bg-frost-wash/);
  });

  it("says which row it selects or clears", () => {
    const onSelect = vi.fn();
    const label = SelectRow({ line: line({ id: "t7" }), selected: false, onSelect });
    const input: unknown = label.props.children;
    if (!isValidElement(input)) throw new Error("Expected the checkbox.");
    const { onChange } = (input as ReactElement<{
      onChange: (event: { target: { checked: boolean } }) => void;
    }>).props;

    onChange({ target: { checked: true } });
    onChange({ target: { checked: false } });

    expect(onSelect.mock.calls).toEqual([
      ["t7", true],
      ["t7", false],
    ]);
  });
});
