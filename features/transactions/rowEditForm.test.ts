import { describe, expect, it } from "vitest";
import type { RowTrip } from "@/features/trips/rowTrip";
import {
  comparedWith,
  editFrom,
  droppedLinks,
  fieldsFor,
  isUnsaved,
  linksShown,
  needsReload,
  reimbursementFrom,
  rowForm,
  rowWarning,
  sentAgain,
  shownRow,
  typeChoices,
  withFormType,
  type RowForm,
} from "./rowEditForm";
import type { RowEdit } from "./rowEdits";
import type { TransactionLine } from "./transactionsScreenData";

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

const PAIRED = line({
  type: "transfer",
  typeLabel: "Transfer",
  categoryId: null,
  category: null,
  paired: true,
  pairedWith: { account: "US Checking", amount: "-$812.40" },
});

const IN_LAKE: RowTrip = { tripId: "lake", tripCategoryId: "food" };

function edited(row: TransactionLine, changes: Partial<RowForm>) {
  return editFrom(rowForm(row), { ...rowForm(row), ...changes });
}

describe("shownRow", () => {
  it("sends the type, the stored category and whether the row is paired", () => {
    expect(shownRow(line())).toEqual({
      type: "spending",
      categoryId: "cat-groceries",
      paired: false,
    });
    expect(shownRow(PAIRED)).toEqual({ type: "transfer", categoryId: null, paired: true });
  });

  it("sends the stored category even when the list can't name it", () => {
    expect(shownRow(line({ category: null })).categoryId).toBe("cat-groceries");
  });

  it("sends the trip the form read, or none, and says nothing of one it hasn't read", () => {
    expect(shownRow(line(), IN_LAKE).tripId).toBe("lake");
    expect(shownRow(line(), null).tripId).toBeNull();
    expect(shownRow(line())).not.toHaveProperty("tripId");
  });

  it("sends every trip this form sent before, because any of those saves can have landed", () => {
    expect(shownRow(line(), IN_LAKE, [null, IN_LAKE]).sentTrips).toEqual([null, IN_LAKE]);
    expect(shownRow(line(), IN_LAKE)).not.toHaveProperty("sentTrips");
  });
});

describe("needsReload, when the page can't show what was stored", () => {
  const stored = rowForm(line({ type: "reimbursement", categoryId: null, category: null, moneyIn: true }));

  it("is for a reimbursement that was sent as another type and is put back", () => {
    expect(needsReload(stored, stored, { type: "income" })).toBe(true);
    expect(needsReload(stored, stored, { type: null })).toBe(true);
    // Other payments were sent, and the form shows the first ones again.
    expect(needsReload(stored, stored, { type: "reimbursement" })).toBe(true);
  });

  it("isn't for a type that wasn't sent, another type now, or payments chosen since", () => {
    expect(needsReload(stored, stored, { label: "Sam" })).toBe(false);
    expect(needsReload(stored, withFormType(stored, ""), { type: "income" })).toBe(false);
    expect(needsReload(stored, withFormType(stored, "income"), { type: "income" })).toBe(false);
    expect(needsReload(stored, { ...stored, payments: PAYMENTS }, { type: "income" })).toBe(false);
    expect(needsReload(rowForm(MONEY_IN), stored, { type: "income" })).toBe(false);
  });
});

describe("sentAgain, when the page can't show what was stored", () => {
  const form = rowForm(line());

  it("sends every field sent before as it's now, though it looks as it did at first", () => {
    expect(sentAgain({ label: "Refund", hidden: true }, form)).toEqual({ label: "", hidden: false });
    expect(sentAgain({ type: "income", categoryId: null }, form)).toEqual({
      type: "spending",
      categoryId: "cat-groceries",
    });
    expect(sentAgain({ categoryId: "cat-dining" }, withFormType(form, ""))).toEqual({ type: null, categoryId: null });
  });

  it("sends nothing that wasn't sent before, and no type for a reimbursement", () => {
    expect(sentAgain({}, form)).toEqual({});
    const again = withFormType({ ...form, label: "Sam" }, "reimbursement");
    expect(sentAgain({ type: "reimbursement", label: "Refund", trip: IN_LAKE }, again)).toEqual({ label: "Sam" });
    // Split by another tab since, which no plain edit can write.
    expect(sentAgain({ type: "income" }, { ...form, type: "split", categoryId: "" })).toEqual({});
  });
});

describe("the trip Edit Row sends", () => {
  /** The form as it opened, with the row's trip once it's read. */
  const opened = (trip?: RowTrip | null): RowForm => ({ ...rowForm(line()), trip });
  const sends = (start: RowForm, chosen?: RowTrip | null, before: RowEdit = {}) =>
    editFrom(comparedWith(start, line(), before), { ...rowForm(line()), trip: chosen });
  const CITY = { tripId: "city", tripCategoryId: null };

  it("is the one chosen, with its category, or none", () => {
    expect(sends(opened(IN_LAKE), CITY)).toEqual({ trip: CITY });
    expect(sends(opened(IN_LAKE), { ...IN_LAKE, tripCategoryId: null })).toEqual({
      trip: { ...IN_LAKE, tripCategoryId: null },
    });
    expect(sends(opened(IN_LAKE), null)).toEqual({ trip: null });
  });

  it("is left out when nobody chose one, or the row's own was chosen again", () => {
    expect(sends(opened(IN_LAKE))).toEqual({});
    expect(sends(opened())).toEqual({});
    expect(sends(opened(IN_LAKE), { ...IN_LAKE })).toEqual({});
    expect(sends(opened(null), null)).toEqual({});
  });

  it("is sent when the row's own is put back after a save that may have stored another", () => {
    expect(sends(opened(IN_LAKE), IN_LAKE, { trip: CITY })).toEqual({ trip: IN_LAKE });
  });

  it("is dropped once the row is split, because only its parts have one", () => {
    const now = line({ type: "split", typeLabel: "Split", categoryId: null, category: null });
    const start = comparedWith(opened(IN_LAKE), now, {});

    expect(editFrom(start, fieldsFor(now, { ...opened(), label: "Bill", trip: CITY }))).toEqual({ label: "Bill" });
  });

  it("goes with a new reimbursement too, and counts as a change on its own", () => {
    const start = { ...rowForm(MONEY_IN), trip: IN_LAKE };
    const form = { ...withFormType(rowForm(MONEY_IN), "reimbursement"), trip: CITY };

    expect(reimbursementFrom(start, form)?.edit).toEqual({ trip: CITY });
    expect(isUnsaved(line(), opened(IN_LAKE), { ...rowForm(line()), trip: CITY })).toBe(true);
    expect(isUnsaved(line(), opened(IN_LAKE), rowForm(line()))).toBe(false);
  });
});

describe("rowForm", () => {
  it("starts from what the row holds", () => {
    expect(rowForm(line())).toEqual({
      label: "",
      type: "spending",
      categoryId: "cat-groceries",
      hidden: false,
    });
  });

  it("starts with the owner's label, not the bank text", () => {
    expect(
      rowForm(line({ title: "Corner shop", bankText: "CORNER MARKET" })).label,
    ).toBe("Corner shop");
  });

  it("starts blank for a row with no type", () => {
    expect(
      rowForm(
        line({ type: null, typeLabel: null, categoryId: null, category: null }),
      ),
    ).toMatchObject({ type: "", categoryId: "" });
  });

  it("starts with the row's hidden state", () => {
    expect(rowForm(line({ hidden: true })).hidden).toBe(true);
  });
});

describe("withFormType", () => {
  it("clears the category when the type changes", () => {
    expect(withFormType(rowForm(line()), "income")).toMatchObject({
      type: "income",
      categoryId: "",
    });
  });
});

describe("editFrom", () => {
  it("sends nothing when nothing changed", () => {
    expect(editFrom(rowForm(line()), rowForm(line()))).toEqual({});
  });

  it("sends only the label when only the label changed", () => {
    expect(edited(line(), { label: "Corner shop" })).toEqual({
      label: "Corner shop",
    });
  });

  it("sends a blank label when it was cleared", () => {
    const labelled = line({ title: "Corner shop", bankText: "CORNER MARKET" });

    expect(edited(labelled, { label: "   " })).toEqual({ label: "   " });
  });

  it("sends no label when only its spacing changed", () => {
    const labelled = line({ title: "Corner shop", bankText: "CORNER MARKET" });

    expect(edited(labelled, { label: " Corner shop " })).toEqual({});
  });

  it("sends only the hidden state when only that changed", () => {
    expect(edited(line(), { hidden: true })).toEqual({ hidden: true });
  });

  it("sends a new category alone, so the type stays spending", () => {
    expect(edited(line(), { categoryId: "cat-dining" })).toEqual({
      categoryId: "cat-dining",
    });
  });

  it("sends a cleared category as null", () => {
    expect(edited(line(), { categoryId: "" })).toEqual({ categoryId: null });
  });

  it("sends a new type and its cleared category together", () => {
    const form = withFormType(rowForm(line()), "income");

    expect(editFrom(rowForm(line()), form)).toEqual({
      type: "income",
      categoryId: null,
    });
  });

  it("sends No Type as null", () => {
    const form = withFormType(rowForm(line()), "");

    expect(editFrom(rowForm(line()), form)).toEqual({ type: null, categoryId: null });
  });

  it("sends a type and category chosen on a row with neither", () => {
    const open = line({
      type: null,
      typeLabel: null,
      categoryId: null,
      category: null,
    });

    expect(edited(open, { type: "spending", categoryId: "cat-dining" })).toEqual(
      { type: "spending", categoryId: "cat-dining" },
    );
  });
});

describe("what Edit Row compares with", () => {
  const opened = rowForm(line());
  const labelled = line({ title: "Corner shop", bankText: "CORNER MARKET" });

  it("leaves out a field the owner left alone, when a late reply changed it since", () => {
    const start = comparedWith(opened, labelled, {});

    expect(editFrom(start, { ...opened, categoryId: "cat-dining" })).toEqual({
      categoryId: "cat-dining",
    });
  });

  it("sends every field the owner changed, whatever the row holds now", () => {
    const now = line({ type: "income", categoryId: null, category: null, hidden: true });
    const start = comparedWith(opened, now, {});

    expect(editFrom(start, { ...opened, label: "Corner shop" })).toEqual({
      label: "Corner shop",
    });
    expect(editFrom(start, withFormType(opened, "transfer"))).toEqual({
      type: "transfer",
      categoryId: null,
    });
  });

  it("sends a label put back after this dialog's own save stored it", () => {
    const start = comparedWith(opened, labelled, { label: "Corner shop" });

    expect(editFrom(start, opened)).toEqual({ label: "" });
  });

  it("sends nothing for a field put back after a save that stored nothing", () => {
    const start = comparedWith(opened, line(), { label: "Corner shop" });

    expect(editFrom(start, opened)).toEqual({});
  });

  it("sends the type again after a save that only removed the pair", () => {
    const inReview = line({ type: null, typeLabel: null, categoryId: null, category: null });
    const start = comparedWith(rowForm(PAIRED), inReview, { type: "income", categoryId: null });

    expect(editFrom(start, rowForm(PAIRED))).toEqual({ type: "transfer" });
  });

  describe("on a row that was split since the dialog opened", () => {
    const now = line({ type: "split", typeLabel: "Split", categoryId: null, category: null });
    /** What Save Row sends, with the fields as this row can still take them. */
    function sent(form: RowForm, before: RowEdit) {
      const start = comparedWith(opened, now, before);
      const fields = fieldsFor(now, form);
      return { edit: editFrom(start, fields), reimbursement: reimbursementFrom(start, fields) };
    }
    const labelled = { ...opened, label: "App bill", hidden: true };

    it("sends the label and hiding alone, after a refused type or category", () => {
      const only = { edit: { label: "App bill", hidden: true }, reimbursement: null };

      expect(sent({ ...labelled, type: "income", categoryId: "" }, { type: "income", categoryId: null })).toEqual(only);
      expect(sent({ ...labelled, categoryId: "cat-dining" }, { categoryId: "cat-dining" })).toEqual(only);
      // Nothing was sent before: the row was split while the dialog was open.
      expect(sent(labelled, {})).toEqual(only);
    });

    it("drops the payments chosen for a reimbursement, and shows none", () => {
      const form: RowForm = { ...labelled, type: "reimbursement", categoryId: "", payments: PAYMENTS };

      expect(sent(form, { type: "reimbursement" }).reimbursement).toBeNull();
      expect(linksShown(now, fieldsFor(now, form))).toBeNull();
    });

    it("leaves the fields of any other row as they are", () => {
      expect(fieldsFor(line(), labelled)).toBe(labelled);
    });
  });
});

describe("the pair's warning", () => {
  it("says nothing on a paired row until its type changes", () => {
    expect(rowWarning(PAIRED, rowForm(PAIRED))).toBeNull();
  });

  it("names the other row when the type changes", () => {
    expect(
      rowWarning(PAIRED, withFormType(rowForm(PAIRED), "income")),
    ).toEqual({
      before: "Changing the type removes this row's pair with US Checking, ",
      amount: "-$812.40",
      after: ". That row goes back to review.",
    });
  });

  it("warns about No Type too", () => {
    expect(
      rowWarning(PAIRED, withFormType(rowForm(PAIRED), "")),
    ).not.toBeNull();
  });

  it("still warns when the other row is in another month", () => {
    const acrossMonths = { ...PAIRED, pairedWith: null };

    expect(
      rowWarning(acrossMonths, withFormType(rowForm(acrossMonths), "income")),
    ).toEqual({
      before:
        "Changing the type removes this row's pair. The other row goes back to review.",
      amount: null,
      after: "",
    });
  });

  it("says nothing on a row with no pair", () => {
    expect(rowWarning(line(), withFormType(rowForm(line()), "income"))).toBeNull();
  });
});

const MONEY_IN = line({
  type: "income",
  typeLabel: "Income",
  categoryId: null,
  category: null,
  amount: "$100.00",
  moneyIn: true,
});

const DINNER = {
  title: "SAMPLE DINNER",
  detail: "Oct 10 · US Card",
  amount: "-$200.00",
  original: null,
  part: "Part $100.00",
  month: null,
};

const PAYMENTS = {
  choice: { selected: ["dinner"], typed: {} },
  links: [{ paymentId: "dinner", amountMinor: 10000, countedMinor: 10000 }],
  lines: [DINNER],
  leftOver: null,
};

const LINKED = line({
  ...MONEY_IN,
  type: "reimbursement",
  typeLabel: "Reimbursement",
  links: { kind: "reimbursement", paysBack: [DINNER], leftOver: null, notes: [] },
});

describe("a reimbursement in the form", () => {
  it("is offered for money in only, and last", () => {
    const labels = (row: TransactionLine) =>
      typeChoices(row, rowForm(row)).map(({ label }) => label);

    expect(labels(MONEY_IN).at(-1)).toBe("Reimbursement");
    expect(labels(line())).not.toContain("Reimbursement");
  });

  it("saves its links apart from the edit, which leaves out the type and category", () => {
    const start = rowForm(MONEY_IN);
    const form = { ...withFormType(start, "reimbursement"), label: "Sam", hidden: true };

    const edit = { label: "Sam", hidden: true };
    expect(editFrom(start, form)).toEqual(edit);
    expect(reimbursementFrom(start, { ...form, payments: PAYMENTS })).toEqual({
      links: PAYMENTS.links,
      edit,
    });
  });

  it("tells nothing chosen apart from payments the owner cleared", () => {
    const start = rowForm(MONEY_IN);
    const form = withFormType(start, "reimbursement");
    const cleared = { ...PAYMENTS, links: [], lines: [] };

    expect(reimbursementFrom(start, form)?.links).toBeNull();
    expect(reimbursementFrom(start, { ...form, payments: cleared })?.links).toEqual([]);
  });

  it("says a row stays hidden, because the save has to show it in between", () => {
    const hidden = { ...MONEY_IN, hidden: true };
    const start = rowForm(hidden);
    const form = withFormType(start, "reimbursement");

    expect(reimbursementFrom(start, form)?.edit).toEqual({ hidden: true });
    expect(reimbursementFrom(start, { ...form, hidden: false })?.edit).toEqual({ hidden: false });
  });

  it("saves no links when they're as stored, or with another type", () => {
    const start = rowForm(LINKED);

    expect(reimbursementFrom(start, { ...start, label: "Sam" })).toBeNull();
    expect(reimbursementFrom(start, withFormType(start, "income"))).toBeNull();
    expect(editFrom(start, withFormType(start, "income"))).toEqual({ type: "income" });
  });

  it("starts with the payments the row was linked to before", () => {
    const was = { ...MONEY_IN, keptPayments: PAYMENTS };
    const form = withFormType(rowForm(was), "reimbursement", was);

    expect(reimbursementFrom(rowForm(was), form)?.links).toEqual(PAYMENTS.links);
    expect(withFormType(form, "income", was).payments).toBeUndefined();
  });

  it("goes back to the stored payments when its own type is chosen again", () => {
    const income = withFormType(rowForm(LINKED), "income", LINKED);

    expect(linksShown(LINKED, income)).toBeNull();
    const back = withFormType(income, "reimbursement", LINKED);
    expect(linksShown(LINKED, back)).toBe(LINKED.links);
    expect(reimbursementFrom(rowForm(LINKED), back)).toBeNull();
  });

  it("lists what was chosen over what's stored, and nothing on a row with neither", () => {
    const chosen = { ...rowForm(LINKED), payments: { ...PAYMENTS, lines: [], links: [] } };
    expect(linksShown(LINKED, chosen)).toMatchObject({ paysBack: [] });

    const fresh = withFormType(rowForm(MONEY_IN), "reimbursement", MONEY_IN);
    expect(linksShown(MONEY_IN, fresh)).toMatchObject({ kind: "reimbursement", paysBack: [] });
    expect(linksShown(MONEY_IN, rowForm(MONEY_IN))).toBeNull();
  });

  it("still lists its payments while it's hidden, and doesn't save them again", () => {
    const hidden = { ...LINKED, hidden: true, links: null, keptPayments: PAYMENTS };

    expect(linksShown(hidden, rowForm(hidden))).toMatchObject({ paysBack: [DINNER] });
    expect(reimbursementFrom(rowForm(hidden), { ...rowForm(hidden), hidden: false })).toBeNull();
  });
});

describe("links the save removes", () => {
  const was = { ...MONEY_IN, unfitPayments: 1 };
  const again = (row: TransactionLine) => withFormType(rowForm(row), "reimbursement", row);

  it("are named before a row is made a reimbursement again", () => {
    expect(droppedLinks(was, again(was))).toBe(
      "A payment linked to this row is hidden, paid back in full or no longer Spending. Saving removes that link.",
    );
    const two = { ...was, unfitPayments: 2 };
    expect(droppedLinks(two, again(two))).toMatch(/^2 payments .* those links\.$/);
  });

  it("are named once other payments are chosen for a stored one", () => {
    const linked = { ...LINKED, unfitPayments: 1 };

    expect(droppedLinks(linked, rowForm(linked))).toBeNull();
    expect(droppedLinks(linked, { ...rowForm(linked), payments: PAYMENTS })).not.toBeNull();
  });

  it("aren't there with another type, or when every payment fits", () => {
    expect(droppedLinks(was, rowForm(was))).toBeNull();
    expect(droppedLinks(MONEY_IN, again(MONEY_IN))).toBeNull();
  });
});

describe("the link's warning", () => {
  const PAYMENT = line({ links: { kind: "payment", counted: "$100.00", paidBack: [DINNER] } });
  const textOf = (row: TransactionLine, changes: Partial<RowForm>) =>
    rowWarning(row, { ...rowForm(row), ...changes })?.before ?? null;

  it.each<[string, TransactionLine, Partial<RowForm>, string]>([
    ["a payment's type", PAYMENT, { type: "personal" }, "This payment has a reimbursement linked. If you change the type, the reimbursement stops counting against it."],
    ["a payment hidden", PAYMENT, { hidden: true }, "This payment has a reimbursement linked. If you hide this row, the reimbursement stops counting against it."],
    ["a reimbursement's type", LINKED, { type: "income" }, "This reimbursement is linked to a payment. If you change the type, it stops counting against that payment."],
    ["a reimbursement hidden", LINKED, { hidden: true }, "This reimbursement is linked to a payment. If you hide this row, it stops counting against that payment."],
  ])("shows for %s", (_name, row, changes, text) => {
    expect(textOf(row, changes)).toBe(text);
  });

  it("says nothing for a label or category, or on a row with no link that counts", () => {
    const waiting = line({ ...LINKED, links: { kind: "reimbursement", paysBack: [], leftOver: null, notes: [] } });

    expect(textOf(PAYMENT, { label: "Lunch", categoryId: "cat-dining" })).toBeNull();
    expect(textOf(waiting, { type: "income" })).toBeNull();
    expect(textOf(line(), { hidden: true })).toBeNull();
  });
});

describe("isUnsaved", () => {
  const row = line();
  const opened = rowForm(row);

  it("is true once anything differs, and false again when it's put back", () => {
    expect(isUnsaved(row, opened, opened)).toBe(false);
    expect(isUnsaved(row, opened, { ...opened, label: "  " })).toBe(false);
    expect(isUnsaved(row, opened, { ...opened, label: "Corner shop" })).toBe(true);
    expect(isUnsaved(row, opened, { ...opened, hidden: true })).toBe(true);
    expect(isUnsaved(row, opened, withFormType(opened, "income"))).toBe(true);
    expect(isUnsaved(MONEY_IN, rowForm(MONEY_IN), withFormType(rowForm(MONEY_IN), "reimbursement"))).toBe(true);
  });
});
