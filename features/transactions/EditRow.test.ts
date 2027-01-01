import {
  Children,
  createElement,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Dialog } from "@/components/ui/dialog";
import type { RowTrips, RowTripsRead } from "@/features/trips/rowTrip";
import { EditRowDialog, EditRowFields, EditRowForm } from "./EditRow";
import { editFrom, rowForm, withFormType, type RowForm } from "./rowEditForm";
import { RowTripFields } from "./RowTripFields";
import type { TransactionLine } from "./transactionsScreenData";

vi.mock("@/features/auth/requireSession", () => ({
  requireSession: vi.fn(),
  serverClient: vi.fn(),
}));

const CATEGORIES = [
  { id: "cat-groceries", name: "Groceries" },
  { id: "cat-dining", name: "Dining" },
];

/** The row is in the first of them, so every menu can be used. */
const TRIPS: RowTrips = {
  choices: [
    { id: "lake", name: "Lake Weekend", categories: [{ id: "food", name: "Food" }] },
    { id: "city", name: "City Trip", categories: [] },
  ],
  trip: { tripId: "lake", tripCategoryId: "food" },
};

function line(extra: Partial<TransactionLine> = {}): TransactionLine {
  return {
    id: "t1",
    date: "Oct 28",
    title: "CORNER MARKET",
    bankText: null,
    purpose: null,
    bankType: "Sale",
    bankCategory: "Groceries",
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

const PAIRED = line({
  type: "transfer",
  typeLabel: "Transfer",
  categoryId: null,
  category: null,
  paired: true,
  pairedWith: { account: "US Checking", amount: "-$812.40" },
});

/** Money in, stored as a reimbursement. */
function reimbursement(extra: Partial<TransactionLine>): TransactionLine {
  return line({
    type: "reimbursement",
    typeLabel: "Reimbursement",
    categoryId: null,
    category: null,
    amount: "$100.00",
    moneyIn: true,
    ...extra,
  });
}

function fieldsProps(row: TransactionLine, form: RowForm = rowForm(row)) {
  return {
    line: row,
    form,
    categories: CATEGORIES,
    trips: TRIPS,
    fieldId: "edit",
    saving: false,
    unsaved: false,
    onSplit: () => {},
    onChange: () => {},
    onChoose: () => {},
    onLeave: () => {},
  };
}

function renderFields(row: TransactionLine, form?: RowForm) {
  return renderToStaticMarkup(createElement(EditRowFields, fieldsProps(row, form)));
}

function renderForm(row: TransactionLine) {
  return renderToStaticMarkup(
    createElement(
      Dialog,
      { open: true },
      createElement(EditRowForm, {
        line: row,
        categories: CATEGORIES,
        onClose: () => {},
      }),
    ),
  );
}

type Control = ReactElement<{
  id?: string;
  children?: ReactNode;
  onChange: (change: { target: { value: string } } | boolean) => void;
}>;

/** Finds a control by its ID, so a test can use it with no browser. */
function controlById(node: ReactNode, id: string): Control | undefined {
  for (const child of Children.toArray(node)) {
    if (!isValidElement(child)) continue;
    const element = child as Control;
    if (element.props.id === id) return element;
    const found = controlById(element.props.children, id);
    if (found !== undefined) return found;
  }
  return undefined;
}

function use(id: string, row: TransactionLine, value: string) {
  const onChange = vi.fn();
  const fields = EditRowFields({ ...fieldsProps(row), onChange });

  controlById(fields, id)?.props.onChange({ target: { value } });

  return onChange;
}

const LABEL_FIELD = ">Label</label>";

describe("the bank's fields", () => {
  it("show above the editable ones", () => {
    const html = renderFields(line());

    expect(html.indexOf("Bank Text")).toBeGreaterThan(-1);
    expect(html.indexOf("Bank Text")).toBeLessThan(html.indexOf(LABEL_FIELD));
    expect(html.indexOf("Bank Category")).toBeLessThan(
      html.indexOf(LABEL_FIELD),
    );
  });

  it("are read-only", () => {
    const [bankFields] = renderFields(line()).split(LABEL_FIELD);

    expect(bankFields).not.toMatch(/<(input|select|textarea)/);
  });

  it("show each field by name", () => {
    const html = renderFields(
      line({ purpose: "Card payment", bankType: "Debit", bankCategory: "Food" }),
    );

    for (const fact of [
      ["Bank Text", "CORNER MARKET"],
      ["Amount", "-$64.18"],
      ["Date", "Oct 28"],
      ["Account", "US Card"],
      ["Purpose", "Card payment"],
      ["Bank Type", "Debit"],
      ["Bank Category", "Food"],
    ]) {
      expect(html).toMatch(
        new RegExp(
          `<dt[^>]*>${fact[0]}</dt><dd[^>]*>(<span[^>]*>)?${fact[1].replace("$", "\\$")}`,
        ),
      );
    }
  });

  it("show the bank text, not the label, on a row with a label", () => {
    const html = renderFields(
      line({ title: "Corner shop", bankText: "CORNER MARKET" }),
    );

    expect(html).toMatch(
      /<dt[^>]*>Bank Text<\/dt><dd[^>]*><span[^>]*>CORNER MARKET/,
    );
  });

  it("show a hyphen for what the bank didn't give", () => {
    const html = renderFields(line({ bankType: null, bankCategory: null }));

    expect(html).toMatch(/<dt[^>]*>Purpose<\/dt><dd[^>]*>-</);
    expect(html).toMatch(/<dt[^>]*>Bank Type<\/dt><dd[^>]*>-</);
    expect(html).toMatch(/<dt[^>]*>Bank Category<\/dt><dd[^>]*>-</);
  });

  it("show the same two amounts as the row, so the sign rule stays in one place", () => {
    const html = renderFields(line({ amount: "-$13.14", original: "-€12.00" }));

    expect(html).toContain("-$13.14");
    expect(html).toContain("-€12.00");
  });
});

describe("the linked rows", () => {
  const other = {
    title: "SAMPLE OTHER",
    detail: "Nov 3 · Savings",
    amount: "$108.00",
    original: "€100.00",
    part: "Part used",
    month: { href: "/transactions?month=2026-11", text: "Show in November 2026" },
  };

  it("list what paid a payment back, and what counts of it", () => {
    const html = renderFields(
      line({ links: { kind: "payment", counted: "$60.00", paidBack: [other] } }),
    );

    expect(html).toMatch(/<section aria-label="Paid Back"/);
    for (const text of ["SAMPLE OTHER", "Nov 3 · Savings", ">Counted<", ">$60.00<"]) {
      expect(html).toContain(text);
    }
    expect(html).toMatch(/>\$108\.00<\/div><div[^>]*>€100\.00<\/div><div[^>]*>Part used</);
    expect(html).toMatch(/<a[^>]*href="\/transactions\?month=2026-11"[^>]*>Show in November 2026</);
    expect(html).not.toContain("aria-disabled");
  });

  it("say their link is unavailable while the row saves", () => {
    const row = line({ links: { kind: "payment", counted: "$60.00", paidBack: [other] } });
    const html = renderToStaticMarkup(
      createElement(EditRowFields, { ...fieldsProps(row), saving: true }),
    );

    const [link] = html.match(/<a[^>]*>Show in November 2026</) ?? [];
    expect(link).toContain('aria-disabled="true"');
  });

  it("list what a reimbursement pays back, with the part it uses", () => {
    const html = renderFields(
      reimbursement({
        links: {
          kind: "reimbursement",
          paysBack: [{ ...other, amount: "-$200.00", part: "Part $100.00", month: null }],
          leftOver: null,
          notes: [],
        },
      }),
    );

    expect(html).toMatch(/<section aria-label="Pays Back"/);
    expect(html).toContain("-$200.00");
    expect(html).toContain("Part $100.00");
    expect(html).toContain("Nothing left over.");
    expect(html).toContain(">Change Payment...</button>");
    expect(html).not.toMatch(/Show in|Not saved yet/);
  });

  it("say what's left over, which isn't income on a row that will be hidden", () => {
    const row = reimbursement({
      links: { kind: "reimbursement", paysBack: [other], leftOver: "$40.00", notes: [] },
    });
    const html = renderFields(row);

    expect(html).toContain("$40.00 left over, counted as income.");
    expect(html).not.toContain("Nothing left over.");
    expect(renderFields(row, { ...rowForm(row), hidden: true })).toContain("$40.00 left over.");
  });

  it("aren't there on a row that's neither", () => {
    expect(renderFields(line())).not.toMatch(/Paid Back|Pays Back/);
  });

  describe("of money in that's being made a reimbursement", () => {
    const income = reimbursement({ type: "income", typeLabel: "Income", links: null });
    const form = withFormType(rowForm(income), "reimbursement", income);
    const NONE = "No payment chosen yet. This row counts as income until you choose one.";

    it("ask for its payment", () => {
      const html = renderFields(income, form);

      expect(html).toMatch(/<section aria-label="Pays Back"/);
      expect(html).toContain(NONE);
      expect(html).toContain(">Choose Payment...</button>");
      expect(renderFields(income)).not.toContain("Pays Back");
    });

    it("list what was chosen, and say it isn't stored yet", () => {
      const payments = {
        choice: { selected: ["dinner"], typed: {} },
        links: [],
        lines: [{ ...other, title: "SAMPLE DINNER", month: null }],
        leftOver: null,
      };
      const html = renderFields(income, { ...form, payments });

      expect(html).toContain("SAMPLE DINNER");
      expect(html).toContain("Nothing left over. Not saved yet.");
      expect(html).toContain(">Change Payment...</button>");
    });

    it("can be chosen for a hidden row too, which counts as no income", () => {
      const html = renderFields({ ...income, hidden: true }, { ...form, hidden: true });

      expect(html).toMatch(/<button(?![^>]*disabled="")[^>]*>Choose Payment\.\.\.</);
      expect(html).toContain("No payment chosen yet.");
      expect(html).not.toContain("counts as income");
    });

    it("say which stored link the save removes", () => {
      const dropped = "is hidden, paid back in full or no longer Spending. Saving removes that link.";

      expect(renderFields({ ...income, unfitPayments: 1 }, form)).toContain(dropped);
      expect(renderFields(income, form)).not.toContain(dropped);
    });
  });
});

describe("the editable fields", () => {
  it("offer Label, capped at 100 characters", () => {
    const html = renderFields(line());

    expect(html).toContain(LABEL_FIELD);
    expect(html).toContain('maxLength="100"');
    expect(html).toContain('placeholder="Corner Market"');
    expect(html).toContain(
      "Shows first on this row. The bank text stays under it.",
    );
  });

  it("start with the row's label, not its bank text", () => {
    const html = renderFields(
      line({ title: "Corner shop", bankText: "CORNER MARKET" }),
    );

    expect(html).toContain('value="Corner shop"');
  });

  it("don't offer Reimbursement on money out", () => {
    expect(renderFields(line())).not.toContain("Reimbursement");
  });

  describe("on a stored reimbursement", () => {
    const row = line({
      type: "reimbursement",
      typeLabel: "Reimbursement",
      categoryId: null,
      category: null,
    });
    const chosen = (html: string) => html.match(/<option[^>]*selected=""[^>]*>([^<]*)</)?.[1];

    it("show its type, not No Type", () => {
      expect(chosen(renderFields(row))).toBe("Reimbursement");
    });

    it("keep its type to go back to, and going back saves nothing", () => {
      const changed = withFormType(rowForm(row), "spending");
      expect(renderFields(row, changed)).toContain(">Reimbursement</option>");

      const onChange = vi.fn();
      const fields = EditRowFields({ ...fieldsProps(row, changed), onChange });
      controlById(fields, "edit-type")?.props.onChange({ target: { value: "reimbursement" } });
      const [[back]] = onChange.mock.calls as [[RowForm]];

      expect(chosen(renderFields(row, back))).toBe("Reimbursement");
      expect(editFrom(rowForm(row), back)).toEqual({});
    });

    it("still show it when the row behind the form has changed since", () => {
      const now = line({ type: "income", typeLabel: "Income", categoryId: null, category: null });

      expect(chosen(renderFields(now, rowForm(row)))).toBe("Reimbursement");
    });
  });

  it("offer every other type and No Type", () => {
    const html = renderFields(line());

    for (const option of [
      "No Type",
      "Spending",
      "Income",
      "Transfer",
      "Saved",
      "Personal",
    ]) {
      expect(html).toContain(`>${option}</option>`);
    }
  });

  it("offer every category and No Category", () => {
    const html = renderFields(line());

    for (const option of ["No Category", "Groceries", "Dining"]) {
      expect(html).toContain(`>${option}</option>`);
    }
  });

  it("leave the category open on spending", () => {
    expect(renderFields(line())).not.toMatch(/<select[^>]*\sdisabled=""/);
  });

  it("make the category unavailable on any other type", () => {
    const row = line({ type: "income", typeLabel: "Income", categoryId: null });

    expect(renderFields(row)).toMatch(/<select[^>]*\sdisabled=""/);
  });

  it("offer hiding as a checkbox", () => {
    const html = renderFields(line());

    expect(html).toContain("Hide this row from totals");
    expect(html).toMatch(/type="checkbox"/);
    expect(html).not.toMatch(/type="checkbox"[^>]*checked/);
  });

  it("show a hidden row's checkbox as selected, so clearing it brings the row back", () => {
    expect(renderFields(line({ hidden: true }))).toMatch(
      /type="checkbox"[^>]*checked/,
    );
  });

  it("change the label", () => {
    expect(use("edit-label", line(), "Corner shop")).toHaveBeenCalledWith({
      ...rowForm(line()),
      label: "Corner shop",
    });
  });

  it("clear the category when the type changes", () => {
    expect(use("edit-type", line(), "income")).toHaveBeenCalledWith({
      ...rowForm(line()),
      type: "income",
      categoryId: "",
    });
  });

  it("change the category", () => {
    expect(use("edit-category", line(), "cat-dining")).toHaveBeenCalledWith({
      ...rowForm(line()),
      categoryId: "cat-dining",
    });
  });

  it("change the hidden state", () => {
    const onChange = vi.fn();
    const fields = EditRowFields({ ...fieldsProps(line()), onChange });

    controlById(fields, "edit-hidden")?.props.onChange(true);

    expect(onChange).toHaveBeenCalledWith({
      ...rowForm(line()),
      hidden: true,
    });
  });
});

describe("the row's trip", () => {
  const menu = (html: string, name: string) =>
    html.match(new RegExp(`<select[^>]*id="edit-${name}"[\\s\\S]*?</select>`))?.[0] ?? "";
  const fieldsWith = (trips: RowTripsRead, row = line()) =>
    renderToStaticMarkup(createElement(EditRowFields, { ...fieldsProps(row), trips }));

  it("shows with its own category, between the budget's category and hiding the row", () => {
    const html = renderFields(line());

    expect(menu(html, "trip")).toContain('<option value="lake" selected="">Lake Weekend</option>');
    expect(menu(html, "trip-category")).toContain('<option value="food" selected="">Food</option>');
    const places = ['id="edit-category"', 'id="edit-trip"', 'id="edit-trip-category"', 'id="edit-hidden"'].map(
      (id) => html.indexOf(id),
    );
    expect(places).not.toContain(-1);
    expect(places).toEqual([...places].sort((a, b) => a - b));
  });

  it("can be changed on every type, and says when it won't count", () => {
    const html = renderFields(line({ type: "personal", categoryId: null, category: null }));

    expect(menu(html, "trip")).not.toMatch(/ disabled=""/);
    expect(html).toMatch(/<p id="edit-trip-hint"[^>]*>Only Spending rows count in a trip&#x27;s total\.<\/p>/);
    expect(menu(html, "trip")).toContain('aria-describedby="edit-trip-hint"');
  });

  it("keeps its place while the trips are read, and when they can't be", () => {
    for (const trips of ["loading", "failed"] as const) {
      const html = fieldsWith(trips);
      expect(menu(html, "trip")).toMatch(/^<select[^>]* disabled=""/);
      expect(menu(html, "trip-category")).toMatch(/^<select[^>]* disabled=""/);
    }
  });

  /** What choosing this in one of the two menus gives the form. */
  function choose(name: string, value: string): RowForm {
    const onChange = vi.fn();
    const props = { ...fieldsProps(line()), onChange };
    const fields = Children.toArray((EditRowFields(props) as ReactElement<{ children: ReactNode }>).props.children);
    const trip = fields.find((field) => isValidElement(field) && field.type === RowTripFields);
    const { view, fieldId, onChange: pass } = (trip as ReactElement<Parameters<typeof RowTripFields>[0]>).props;
    const menus = Children.toArray(
      (RowTripFields({ view, fieldId, onChange: pass }) as ReactElement<{ children: ReactNode }>).props.children,
    ) as ReactElement<{ id: string; onChange: (value: string) => void }>[];
    menus.find((one) => one.props.id === `edit-${name}`)?.props.onChange(value);
    const [[form]] = onChange.mock.calls as [[RowForm]];
    return form;
  }

  it("takes another trip with no category, or none", () => {
    expect(choose("trip", "city")).toEqual({
      ...rowForm(line()),
      trip: { tripId: "city", tripCategoryId: null },
    });
    expect(choose("trip", "").trip).toBeNull();
    expect(choose("trip-category", "").trip).toEqual({ tripId: "lake", tripCategoryId: null });
  });
});

describe("a paired row", () => {
  it("shows no warning until its type changes", () => {
    expect(renderFields(PAIRED)).not.toContain("removes this row&#x27;s pair");
  });

  it("warns before saving when its type changes", () => {
    const html = renderFields(PAIRED, {
      ...rowForm(PAIRED),
      type: "income",
    });

    expect(html).toContain(
      'Changing the type removes this row&#x27;s pair with US Checking, <span class="whitespace-nowrap">-$812.40</span>. That row goes back to review.',
    );
  });

  it("warns with no amount when the other row is in another month", () => {
    const acrossMonths = { ...PAIRED, pairedWith: null };

    const html = renderFields(acrossMonths, {
      ...rowForm(acrossMonths),
      type: "income",
    });

    expect(html).toContain(
      "<span>Changing the type removes this row&#x27;s pair. The other row goes back to review.</span>",
    );
  });
});

describe("EditRowForm", () => {
  it("has a title, Save Row as the one main action, and Cancel", () => {
    const html = renderForm(line());

    expect(html).toContain(">Edit Row</h2>");
    expect(html).toMatch(/type="submit"[^>]*>Save Row</);
    expect(html).toContain(">Cancel</button>");
  });

  it("offers Close for a phone, where it fills the screen", () => {
    expect(renderForm(line())).toMatch(
      /<button[^>]*md:hidden[^>]*aria-label="Close"|<button[^>]*aria-label="Close"[^>]*md:hidden/,
    );
  });

  it("stacks its actions on a phone with Save Row first", () => {
    expect(renderForm(line())).toMatch(/max-md:flex-col-reverse/);
  });

  it("holds no failure message to start with", () => {
    expect(renderForm(line())).not.toContain("wasn&#x27;t saved");
  });
});

describe("EditRowDialog", () => {
  const dialog = EditRowDialog({
    line: line(),
    categories: CATEGORIES,
    onClose: () => {},
  }) as ReactElement<{ children: ReactElement<{ className: string }> }>;

  it("fills a phone's screen and is 560px wide above that", () => {
    const { className } = dialog.props.children.props;

    expect(className).toContain("max-w-[560px]");
    expect(className).toContain("max-md:h-dvh");
    expect(className).toContain("max-md:w-full");
    expect(className).toContain("max-md:rounded-none");
  });
});
