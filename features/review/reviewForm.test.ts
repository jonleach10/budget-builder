import { describe, expect, it } from "vitest";
import type { TransactionLine } from "@/features/transactions/transactionsScreenData";
import {
  acceptLabel,
  decisionEdit,
  noMerchantEdit,
  noMerchantForm,
  NO_RESULTS,
  refusedSave,
  resultNotices,
  rowSavedNotice,
  showsUse,
  START_DECISION,
  withDecisionType,
  withRefused,
  withSaved,
} from "./reviewForm";

const SUGGESTION = { categoryId: "cat-groceries", name: "Groceries" };

function line(extra: Partial<TransactionLine> = {}): TransactionLine {
  return {
    id: "t1",
    date: "Oct 3",
    title: "[REDACTED]",
    bankText: null,
    purpose: null,
    bankType: null,
    bankCategory: null,
    accountId: "acc-us",
    account: "Joint Checking",
    type: null,
    typeLabel: null,
    categoryId: null,
    category: null,
    amount: "-$40.00",
    original: null,
    needsReview: true,
    paired: false,
    pairedWith: null,
    moneyIn: false,
    charge: { postedOn: "2026-10-03", amount: { minor: -4000, currency: "USD" } },
    links: null,
    hidden: false,
    ...extra,
  };
}

describe("a group's decision", () => {
  it("starts as spending with no category, so nothing is chosen for the owner", () => {
    expect(START_DECISION).toEqual({ type: "spending", categoryId: "" });
    expect(decisionEdit(START_DECISION)).toBeNull();
  });

  it("gives a category, which makes the rows spending", () => {
    expect(
      decisionEdit({ type: "spending", categoryId: "cat-groceries" }),
    ).toEqual({ categoryId: "cat-groceries" });
  });

  it.each([["income"], ["transfer"], ["saved"], ["personal"]] as const)(
    "gives the type %s with no category",
    (type) => {
      expect(decisionEdit(withDecisionType(START_DECISION, type))).toEqual({
        type,
      });
    },
  );

  it("clears the category when the type changes", () => {
    expect(
      withDecisionType({ type: "spending", categoryId: "cat-groceries" }, "income"),
    ).toEqual({ type: "income", categoryId: "" });
  });

  it("names how many rows Accept saves", () => {
    expect(acceptLabel(6)).toBe("Accept 6 Rows");
    expect(acceptLabel(1)).toBe("Accept 1 Row");
    expect(acceptLabel(1200)).toBe("Accept 1,200 Rows");
  });
});

describe("the notice after Save Row", () => {
  it("is about that row, by its date, with no earlier count", () => {
    expect(rowSavedNotice(line({ date: "Oct 3" }))).toEqual({
      tone: "done",
      text: "The row from Oct 3 was saved.",
    });
  });
});

describe("Use", () => {
  it("shows while the suggestion isn't chosen", () => {
    expect(showsUse(START_DECISION, SUGGESTION)).toBe(true);
  });

  it("hides once the suggestion is the category", () => {
    expect(
      showsUse({ type: "spending", categoryId: "cat-groceries" }, SUGGESTION),
    ).toBe(false);
  });

  it("hides when the type isn't spending", () => {
    expect(showsUse(withDecisionType(START_DECISION, "income"), SUGGESTION)).toBe(
      false,
    );
  });

  it("hides with no suggestion", () => {
    expect(showsUse(START_DECISION, null)).toBe(false);
  });
});

describe("a No Merchant row", () => {
  it("starts with the row's label, spending and no category", () => {
    expect(
      noMerchantForm(line({ title: "Landlord", bankText: "[REDACTED]" })),
    ).toEqual({ label: "Landlord", type: "spending", categoryId: "" });
    expect(noMerchantForm(line())).toEqual({
      label: "",
      type: "spending",
      categoryId: "",
    });
  });

  it("starts with the row's own type when it has one", () => {
    expect(noMerchantForm(line({ type: "spending" })).type).toBe("spending");
  });

  it("saves nothing until something changes", () => {
    expect(noMerchantEdit(line(), noMerchantForm(line()))).toBeNull();
  });

  it("saves a label alone, leaving the row in review", () => {
    const form = { ...noMerchantForm(line()), label: "Landlord" };

    expect(noMerchantEdit(line(), form)).toEqual({ label: "Landlord" });
  });

  it("saves a decision with the label", () => {
    const form = {
      label: "Landlord",
      type: "spending" as const,
      categoryId: "cat-housing",
    };

    expect(noMerchantEdit(line(), form)).toEqual({
      categoryId: "cat-housing",
      label: "Landlord",
    });
  });

  it("clears a label the owner emptied", () => {
    const labeled = line({ title: "Landlord", bankText: "[REDACTED]" });
    const form = { ...noMerchantForm(labeled), label: "  " };

    expect(noMerchantEdit(labeled, form)).toEqual({ label: "  " });
  });

  it("leaves out a label that only gained spaces", () => {
    const labeled = line({ title: "Landlord", bankText: "[REDACTED]" });
    const form = {
      ...noMerchantForm(labeled),
      label: " Landlord ",
      categoryId: "cat-housing",
    };

    expect(noMerchantEdit(labeled, form)).toEqual({ categoryId: "cat-housing" });
  });
});

describe("what the page says after No Merchant saves", () => {
  const refused = refusedSave(line(), "This row wasn't saved.");
  const other = refusedSave(line({ id: "t2", bankText: "TRANSFER" }), "No.");
  const saved = { tone: "done", text: "The row from Oct 3 was saved." } as const;
  const message = { tone: "error", lead: "[REDACTED]", text: "This row wasn't saved." };

  it("tells a refusal once the row's card is gone, by its bank text", () => {
    const results = withRefused(NO_RESULTS, refused);

    expect(resultNotices(results, [])).toEqual([message]);
    expect(resultNotices(results, [{ line: line({ id: "t2" }) }])).toEqual([message]);
  });

  it("leaves a refusal to the card while it's there, and says nothing when nothing was saved", () => {
    expect(resultNotices(withRefused(NO_RESULTS, refused), [{ line: line() }])).toEqual([null]);
    expect(resultNotices(NO_RESULTS, [])).toEqual([null]);
  });

  it("keeps a refusal when another row is saved after it", () => {
    const results = withSaved(withRefused(NO_RESULTS, refused), saved);

    expect(resultNotices(results, [])).toEqual([message]);
    expect(resultNotices(results, [{ line: line() }])).toEqual([saved]);
  });

  it("tells both of two refusals", () => {
    const results = withRefused(withRefused(NO_RESULTS, refused), other);

    expect(resultNotices(results, [])).toEqual([message, other.message]);
  });

  it("leaves out the name of a row with no bank text", () => {
    expect(refusedSave(line({ title: "" }), "No.").message).toEqual({ tone: "error", text: "No." });
    expect(refusedSave(line({ title: "Landlord", bankText: "TRANSFER" }), "No.").message.lead).toBe("TRANSFER");
  });
});
