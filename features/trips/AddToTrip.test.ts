import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Dialog } from "@/components/ui/dialog";
import type { TransactionLine } from "@/features/transactions/transactionsScreenData";
import { SelectionBar } from "./AddToTrip";
import { AddToTripForm } from "./AddToTripDialog";
import type { RowsForTrip } from "./bulkTrip";
import type { OpenRowsForTrip } from "./useRowsForTrip";

vi.mock("@/features/auth/requireSession", () => ({
  requireSession: vi.fn(),
  serverClient: vi.fn(),
}));

/** Only what the dialog lists of a row. Every name and amount is made up. */
const line = (id: string, title: string, amount: string, original: string | null = null) =>
  ({ id, title, date: "Jul 12", account: "Sandbox Card", amount, original }) as TransactionLine;

const LINES = [line("a", "SAMPLE CABIN SUPPLIES", "-$58.40"), line("b", "MUSTER BAHN", "-$44.00", "-€40.00")];

const READ: RowsForTrip = {
  choices: [
    { id: "city", name: "City Trip", categories: [] },
    { id: "lake", name: "Lake Weekend", categories: [{ id: "food", name: "Food" }] },
  ],
  rows: [
    { id: "a", trip: { tripId: "lake", tripCategoryId: null } },
    { id: "b", trip: null },
  ],
  counted: { minor: 10240, rows: 2 },
};

const renderBar = (rows: number) =>
  renderToStaticMarkup(createElement(SelectionBar, { rows, bar: { current: null }, onClear: () => {}, onAdd: () => {} }));

function renderForm(open: Partial<OpenRowsForTrip>) {
  return renderToStaticMarkup(
    createElement(
      Dialog,
      { open: true },
      createElement(AddToTripForm, {
        open: { lines: LINES, read: null, error: null, ...open },
        onClose: () => {},
        onAdded: () => {},
      }),
    ),
  );
}

const submit = (html: string) => html.match(/<button[^>]*type="submit"[^>]*>[^<]*/)?.[0] ?? "";

describe("the bar for the selected rows", () => {
  it("counts them politely, and offers Clear and Add to Trip...", () => {
    const html = renderBar(3);

    expect(html).toMatch(/<p aria-live="polite"[^>]*>3 rows selected<\/p>/);
    expect(html).toContain(">Clear</button>");
    expect(html).toContain(">Add to Trip...</button>");
  });

  it("stays above a phone's edge, and leaves room below the last row", () => {
    const html = renderBar(1);

    expect(html).toContain("env(safe-area-inset-bottom)");
    expect(html).toMatch(/^<div aria-hidden="true" class="h-20 /);
  });

  it("is only an empty live region with none, so the first count is announced", () => {
    const html = renderBar(0);

    expect(html).toMatch(/<p aria-live="polite"[^>]*><\/p>/);
    expect(html).not.toMatch(/<button|role="region"|h-20/);
  });
});

describe("Add Rows to a Trip", () => {
  it("lists the rows, the trip each is in, and what the trip counts", () => {
    const html = renderForm({ read: READ });

    expect(html).toContain("Add 2 Rows to a Trip");
    expect(html).toMatch(/SAMPLE CABIN SUPPLIES<\/div><div[^>]*>Jul 12 · Sandbox Card<\/div><div[^>]*>Now in Lake Weekend</);
    expect(html.match(/Now in /g)).toHaveLength(1);
    expect(html).toContain("-€40.00");
    expect(html).toMatch(/Counted in the trip<\/dt><dd[^>]*>\$102\.40</);
    expect(html).toContain("Rows still count in their monthly budgets.");
  });

  it("starts with no trip, and can't be saved like that", () => {
    const html = renderForm({ read: READ });

    expect(html).toMatch(/<option value="" selected="">Select a Trip</);
    expect(html).toContain("Select a trip first.");
    expect(submit(html)).toMatch(/disabled=""[^>]*>Add to Trip$/);
  });

  it("lists the rows while the trips load", () => {
    const html = renderForm({});

    expect(html).toContain("Loading trips...");
    expect(html).toContain("SAMPLE CABIN SUPPLIES");
    expect(html).not.toContain("Counted in the trip");
    expect(submit(html)).toContain('disabled=""');
  });

  it("says why when they can't be loaded, with no menus to use", () => {
    const html = renderForm({ error: "The trips can't be loaded. Close this, then try again." });

    expect(html).toContain("The trips can&#x27;t be loaded.");
    expect(html).not.toContain("<select");
    expect(submit(html)).toContain('disabled=""');
  });
});
