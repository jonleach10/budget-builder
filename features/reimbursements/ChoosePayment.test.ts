import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Dialog } from "@/components/ui/dialog";
import { ChoosePaymentForm } from "./ChoosePayment";
import type { PaymentsToChoose, PaymentToChoose } from "./choosePayments";
import type { OpenPayments } from "./usePaymentsToChoose";

vi.mock("@/features/auth/requireSession", () => ({
  requireSession: vi.fn(),
  serverClient: vi.fn(),
}));

function payment(id: string, minor: number, extra: Partial<PaymentToChoose> = {}): PaymentToChoose {
  const dollars = `$${(minor / 100).toFixed(2)}`;
  return {
    id,
    postedOn: "2026-10-10",
    shown: {
      title: `SAMPLE ${id.toUpperCase()}`,
      bankText: null,
      detail: "Oct 10 · Card",
      amount: `-${dollars}`,
      original: null,
    },
    total: { minor, currency: "USD" },
    room: { minor, currency: "USD" },
    counted: { minor, currency: "USD" },
    rate: "1",
    old: false,
    ...extra,
  };
}

function payments(
  list: readonly PaymentToChoose[],
  start: PaymentsToChoose["start"] = { selected: [], typed: {} },
): PaymentsToChoose {
  return {
    reimbursement: {
      title: "SAMPLE FRIEND A",
      bankText: null,
      detail: "Oct 12 · Checking",
      shown: { amount: "$100.00", original: null },
      amount: { minor: 10000, currency: "USD" },
      rate: "1",
    },
    payments: list,
    suggested: list.length,
    trips: [],
    start,
    unfit: 0,
  };
}

type Props = Parameters<typeof ChoosePaymentForm>[0];

function render(open: Partial<OpenPayments>, extra: Partial<Props> = {}) {
  return renderToStaticMarkup(
    createElement(
      Dialog,
      { open: true },
      createElement(ChoosePaymentForm, {
        open: { id: "friend", payments: null, error: null, ...open },
        submitText: "Save Payments",
        onClose: () => {},
        onChoose: () => {},
        ...extra,
      }),
    ),
  );
}

const TRATTORIA = payment("trattoria", 20000);
const COFFEE = payment("coffee", 1850);
const only = (id: string) => ({ selected: [id], typed: {} });
/** Each Part field's name, the way a screen reader says it. */
const partLabels = (html: string) =>
  [...html.matchAll(/<label[^>]* for=[^>]*>(Part.*?)<\/label>/g)].map(([, label]) =>
    label.replace(/<[^>]*>/g, ""),
  );
const submit = (html: string) => html.match(/<button[^>]*type="submit"[^>]*>[^<]*/)?.[0] ?? "";

describe("Choose Payment", () => {
  it("only lists its suggestions: nothing is selected, and all of it is left over", () => {
    const html = render({ payments: payments([TRATTORIA, COFFEE]) });

    expect(html).toContain("SAMPLE FRIEND A");
    expect(html).toContain("$200.00 left to pay back");
    expect(html.match(/type="checkbox"/g)).toHaveLength(2);
    expect(html).not.toMatch(/checked=""|>Part</);
    expect(html).toMatch(/Left over, counted as income<\/dt><dd[^>]*>\$100\.00</);
  });

  it("gives a selected payment a Part field, and says what counts", () => {
    const html = render({ payments: payments([TRATTORIA, COFFEE], only("trattoria")) });

    expect(html.match(/checked=""/g)).toHaveLength(1);
    expect(partLabels(html)).toEqual(["Part for SAMPLE TRATTORIA, Oct 10 · Card"]);
    expect(html).toContain('value="100.00"');
    expect(html).toContain("Counts $100.00 of $200.00");
    expect(html).toMatch(/Left over<\/dt><dd[^>]*>\$0\.00</);
    expect(html).not.toContain("Reset Parts");
  });

  it("opens with what Edit Row still holds, not with what's stored", () => {
    const html = render(
      { payments: payments([TRATTORIA, COFFEE], only("trattoria")) },
      { start: { selected: ["coffee"], typed: { coffee: "10" } } },
    );

    expect(html).toContain('value="10"');
    expect(html).toContain("Edited");
    expect(html).toContain("Reset Parts");
    expect(html).not.toContain('value="100.00"');
  });

  it("can't be saved while the parts add up to too much, and says by how much", () => {
    const html = render(
      { payments: payments([TRATTORIA]) },
      { start: { selected: ["trattoria"], typed: { trattoria: "150" } } },
    );

    expect(html).toContain("The parts add up to $50.00 more than the reimbursement. Lower a part.");
    expect(html).toContain('aria-invalid="true"');
    expect(html).not.toContain("Left over");
    expect(submit(html)).toContain('disabled=""');
  });

  it("marks an old payment, and names one that isn't shown by nothing", () => {
    const html = render({
      payments: payments([
        payment("old", 3100, { old: true }),
        payment("hidden", 5000, { shown: null }),
      ]),
    });

    expect(html).toContain("$31.00 left to pay back. Over 90 days before");
    expect(html).toContain("A payment that isn&#x27;t shown");
    expect(html).not.toContain("$50.00");
  });

  it("says a part's currency and how it converts when the payment has another one", () => {
    const hotel = payment("hotel", 20000, {
      total: { minor: 20000, currency: "EUR" },
      room: { minor: 20000, currency: "EUR" },
      counted: { minor: 20000, currency: "EUR" },
      rate: "1.08",
    });
    const html = render({ payments: payments([hotel], only("hotel")) });

    expect(partLabels(html)).toEqual(["Part in USD for SAMPLE HOTEL, Oct 10 · Card"]);
    expect(html).toContain("Counts €107.41 of €200.00, $116.00");
    expect(html).toContain("Each row converts at the rate saved with it");
  });

  it("names each Part field after its payment, and names one that isn't shown by nothing", () => {
    const hidden = payment("hidden", 5000, { shown: null });
    const start = { selected: ["trattoria", "coffee", "hidden"], typed: {} };
    const html = render({ payments: payments([TRATTORIA, COFFEE, hidden], start) });

    expect(partLabels(html)).toEqual([
      "Part for SAMPLE TRATTORIA, Oct 10 · Card",
      "Part for SAMPLE COFFEE, Oct 10 · Card",
      "Part for a payment that isn&#x27;t shown",
    ]);
  });

  it("shows a euro reimbursement in dollars first, and asks for its parts in euros", () => {
    const euros = { minor: 5000, currency: "EUR" };
    const hotel = payment("hotel", 20000, {
      total: { ...euros, minor: 20000 },
      room: { ...euros, minor: 20000 },
      counted: { ...euros, minor: 20000 },
      rate: "1.08",
    });
    const data = payments([hotel], only("hotel"));
    const reimbursement = {
      ...data.reimbursement,
      shown: { amount: "$55.00", original: "€50.00" },
      amount: euros,
      rate: "1.10",
    };
    const html = render({ payments: { ...data, reimbursement } });

    expect(html).toMatch(/>\$55\.00<div[^>]*>€50\.00<\/div>/);
    expect(partLabels(html)).toEqual(["Part in EUR for SAMPLE HOTEL, Oct 10 · Card"]);
  });

  it("doesn't say what's left over counts as income when the row will be hidden", () => {
    const hidden = { submitText: "Done", hidden: true } as const;

    const part = render({ payments: payments([COFFEE], only("coffee")) }, hidden);
    expect(part).toMatch(/Left over<\/dt><dd[^>]*>\$81\.50</);
    expect(part).not.toContain("as income");

    const none = render({ payments: payments([]) }, hidden);
    expect(none).toContain("No payments fit. Search for any payment");
    expect(none).not.toContain("as income");
    expect(render({ payments: payments([]) })).toContain("It counts as income until");
  });

  it("says which stored link the save removes, for Done too, as Edit Row's count can be old", () => {
    const data = payments([TRATTORIA]);
    const unfit = { payments: { ...data, unfit: 1 } };
    const text =
      "A payment linked to this row is hidden, paid back in full or no longer Spending. Saving removes that link.";

    expect(render(unfit)).toContain(text);
    expect(render(unfit, { submitText: "Done" })).toContain(text);
    expect(render({ payments: data })).not.toContain("Saving removes");
  });

  it("offers to select a trip's payments only when a trip has one", () => {
    const button = "Select a Trip&#x27;s Payments...";
    const trips = [{ id: "trip", name: "Lake Weekend", paymentIds: ["coffee"], notShown: 0, splits: 0 }];

    expect(render({ payments: { ...payments([COFFEE]), trips } })).toContain(button);
    expect(render({ payments: payments([COFFEE]) })).not.toContain(button);
  });

  it("waits for its payments, and can't be saved without them", () => {
    const loading = render({});
    expect(loading).toContain("Loading payments...");
    expect(submit(loading)).toContain('disabled=""');

    const failed = render({ error: "The payments can't be loaded. Close this, then try again." });
    expect(failed).not.toContain("Loading payments...");
    expect(failed).toContain("The payments can&#x27;t be loaded.");
    expect(submit(failed)).toContain('disabled=""');
  });

  it("locks while it saves, and shows why a save was refused", () => {
    const open = { payments: payments([TRATTORIA], only("trattoria")) };

    expect(submit(render(open, { saving: true }))).toContain("Saving...");
    expect(render(open, { saveError: "The reimbursement wasn't linked." })).toContain(
      "The reimbursement wasn&#x27;t linked.",
    );
    expect(submit(render(open, { submitText: "Done" }))).toContain("Done");
  });
});
