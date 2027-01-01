import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Dialog } from "@/components/ui/dialog";
import { withRowActions } from "@/features/transactions/__fixtures__/rowEditActions";
import type { TransactionLine } from "@/features/transactions/transactionsScreenData";
import { changeSplitForm, openSplitForm, viewSplitForm, type SplitForm } from "./splitForm";
import { SplitRowDialog, SplitRowForm } from "./SplitRow";
import { LeftToSplit, OfferedParts, PartButtons, PartList } from "./SplitRowParts";
import { fetchShopBills } from "./useShopBills";
import { controlIds } from "./useSplitRow";

/** How the Split form looks as it opens and in each state. Using it is the flows' to check, from SPL-09 on. */

const CATEGORIES = [
  { id: "cat-housing", name: "Housing" },
  { id: "cat-dining", name: "Dining" },
];

const LINE: TransactionLine = {
  id: "bill",
  date: "Dec 16",
  title: "App bill",
  bankText: "SAMPLE BILL",
  purpose: null,
  bankType: null,
  bankCategory: null,
  accountId: "acc-card",
  account: "US Card",
  type: null,
  typeLabel: null,
  categoryId: null,
  category: null,
  amount: "-$7.98",
  original: null,
  needsReview: true,
  paired: false,
  pairedWith: null,
  moneyIn: false,
  charge: { postedOn: "2026-12-16", amount: { minor: -798, currency: "USD" } },
  links: null,
  hidden: false,
};

const SPLIT: TransactionLine = {
  ...LINE,
  type: "split",
  split: {
    parts: [
      { id: "p1", name: "Cloud Storage", type: "spending", categoryId: "cat-housing", detail: "Housing", minor: -299, amount: "-$2.99", original: null },
      { id: "p2", name: null, type: "personal", categoryId: null, detail: "Personal, not in the budget", minor: -499, amount: "-$4.99", original: null },
    ],
  },
};

function renderForm(line: TransactionLine): string {
  return renderToStaticMarkup(
    createElement(
      Dialog,
      { open: true },
      withRowActions(
        createElement(SplitRowForm, { line, categories: CATEGORIES, onClose: () => {}, onDone: () => {} }),
      ),
    ),
  );
}

describe("the Split form as it opens", () => {
  it("shows the bank row, one empty part and all of the charge left, before any bill has come", () => {
    const html = renderForm(LINE);

    expect(html).toContain(">Split Row</h2>");
    expect(html).toMatch(/App bill[\s\S]*SAMPLE BILL[\s\S]*Dec 16 · US Card[\s\S]*-\$7\.98/);
    expect(html).toMatch(/Left to split[\s\S]*\$7\.98/);
    expect(html).toContain("Looking at earlier bills from this shop...");
    expect(html.match(/aria-label="Amount of part \d/g)).toHaveLength(1);
    expect(html).toContain("A split needs at least 2 parts.");
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*disabled=""[^>]*>Save Split</);
    expect(html).not.toContain("Remove Split");
  });

  it("starts from the stored parts on a split row, ready to save, and can take the split away", () => {
    const html = renderForm(SPLIT);

    expect(html).toContain(">Edit Split</h2>");
    expect(html).toContain("Everything is split");
    expect(html).toContain('aria-label="Amount of part 1, Cloud Storage"');
    expect(html).toContain('aria-label="Category of part 1, Cloud Storage"');
    expect(html).toContain('aria-label="Remove part 1, Cloud Storage"');
    expect(html).toContain('aria-label="Amount of part 2"');
    expect(html).toMatch(/value="2\.99"[\s\S]*value="4\.99"/);
    expect(html).toContain(">Remove Split...</button>");
    expect(html).toMatch(/<button(?![^>]*disabled="")[^>]*type="submit"[^>]*>Save Split</);
  });

  it("starts focus on Add Part, and on Cancel for a split that's there already", () => {
    const first = (line: TransactionLine) =>
      renderForm(line).match(/<button[^>]*data-first-focus[^>]*>([^<]*)</g)?.map((tag) => tag.replace(/<[^>]*>|</g, ""));

    expect(first(LINE)).toEqual(["Add Part"]);
    expect(first(SPLIT)).toEqual(["Cancel"]);
  });

  it("announces why it can't be saved, and says so to Save Split too", () => {
    const [, id] = renderForm(LINE).match(/<p id="([^"]*)" role="status"[^>]*>A split needs at least 2 parts\./) ?? [];

    expect(id).toBeDefined();
    expect(renderForm(LINE)).toContain(`aria-describedby="${id}" disabled=""`);
  });

  it("says which currency the parts are in on a euro row", () => {
    const euros = {
      ...LINE,
      amount: "-$32.51",
      original: "-€30.00",
      charge: { postedOn: "2026-12-16", amount: { minor: -3000, currency: "EUR" } },
    };

    expect(renderForm(euros)).toMatch(/Enter each part in EUR\.[\s\S]*Left to split[\s\S]*€30\.00/);
    expect(renderForm(LINE)).not.toContain("Enter each part in");
  });

  it("is closed without a row, and fills a phone's screen with one", () => {
    const props = { categories: CATEGORIES, onClose: () => {}, onDone: () => {} };
    const closed = SplitRowDialog({ line: null, ...props });
    const open = SplitRowDialog({ line: LINE, ...props });

    expect(closed.props.open).toBe(false);
    expect(open.props.open).toBe(true);
    expect(open.props.children.props.className).toContain("max-md:h-dvh");
  });
});

/** The parts of the form for a state it can't open in. */
function renderState(form: SplitForm): string {
  const view = viewSplitForm(form);
  const change = () => {};
  const ids = controlIds("form");
  return renderToStaticMarkup(
    createElement(
      "div",
      null,
      createElement(LeftToSplit, { form, view }),
      createElement(PartList, { form, view, categories: CATEGORIES, ids, namesId: "names", change }),
      createElement(OfferedParts, { form, view, change }),
      createElement(PartButtons, { view, ids, startsHere: true, change }),
    ),
  );
}

describe("the form with what the shop's bills brought", () => {
  const parts = [
    ["Cloud Storage", -299],
    ["Music", -400],
  ] as const;
  const bills = ["2026-10-15", "2026-11-14"];
  const history = {
    rows: bills.map((postedOn) => ({
      id: postedOn,
      postedOn,
      amount: { minor: -699, currency: "USD" },
      type: "split",
      category: null,
      hidden: false,
      name: null,
    })),
    parts: bills.flatMap((transactionId, bill) =>
      // The music was only on the last one.
      parts.slice(0, bill + 1).map(([name, minor], position) => ({
        id: `${transactionId}-${position}`,
        transactionId,
        position,
        amount: { minor, currency: "USD" },
        type: "spending",
        category: "cat-housing",
        name,
      })),
    ),
  };
  const learnt = (minor: number) =>
    changeSplitForm(
      openSplitForm(
        { id: "bill", postedOn: "2026-12-16", amount: { minor, currency: "USD" } },
        null,
        CATEGORIES.map(({ id }) => id),
      ),
      { do: "learn", history },
    );

  it("says where each suggestion is from, and offers what was seen once", () => {
    const html = renderState(learnt(-798));

    expect(html).toContain("Suggested: on the Nov 14 and Oct 15 bills");
    expect(html).toContain("Seen once: Music, $4.00 on Nov 14");
    expect(html).toContain('aria-label="Add Music, $4.00"');
    expect(html).toContain('<option value="Music">');
    expect(html).toContain("Add What&#x27;s Left");
    expect(html).not.toContain("Spread What&#x27;s Left");
  });

  it("offers a price rise to the part it could belong to, by name", () => {
    expect(renderState(learnt(-349))).toMatch(
      /<button[^>]*aria-label="Add \$0\.50 Here, to part 1, Cloud Storage"[^>]*>Add \$0\.50 Here</,
    );
    expect(renderState(learnt(-798))).not.toContain(" Here<");
  });

  it("says how much it's over, and which part could be gone", () => {
    const start = learnt(-798);
    const over = [
      { do: "add" } as const,
      { do: "amount", key: start.nextKey, amount: "7.98" } as const,
    ].reduce(changeSplitForm, start);

    const html = renderState(over);
    expect(html).toMatch(/Over the charge by[\s\S]*\$2\.99/);
    expect(html).toContain("Cloud Storage is $2.99. Remove it if it&#x27;s no longer on the bill.");
  });

  it("has no trip fields without a trip, and names them by their part with one", () => {
    const start = learnt(-798);
    const [{ key }] = start.parts;
    const choices = [
      { id: "city", name: "City Trip", categories: [] },
      { id: "lake", name: "Lake Weekend", categories: [{ id: "food", name: "Food" }] },
    ];
    const withTrips = { ...start, trips: { choices, stored: {}, forNew: null } };
    const inTrip = (tripId: string, tripCategoryId: string | null) =>
      renderState(changeSplitForm(withTrips, { do: "trip", key, trip: { tripId, tripCategoryId } }));

    expect(renderState(start)).not.toContain("Trip of");
    expect(renderState(withTrips)).toMatch(/aria-label="Trip of part 1, Cloud Storage"[^>]*><option value="" selected="">No Trip</);

    const food = inTrip("lake", "food");
    expect(food).toContain('<option value="lake" selected="">Lake Weekend</option>');
    expect(food).toMatch(/aria-label="Trip category of part 1, Cloud Storage"[\s\S]*<option value="food" selected="">Food</);
    // A trip with no categories has none to choose.
    expect(inTrip("city", null)).not.toContain("Trip category of");
  });

  it("ties a wrong amount to its own message", () => {
    const start = learnt(-798);
    const [{ key }] = start.parts;
    const html = renderState(changeSplitForm(start, { do: "amount", key, amount: "two" }));

    expect(html).toMatch(
      new RegExp(`aria-label="Amount of part 1, Cloud Storage"[^>]*aria-invalid="true"[^>]*aria-describedby="form-label-${key}-error"`),
    );
    expect(html).toMatch(new RegExp(`role="alert" id="form-label-${key}-error"[\\s\\S]*Enter an amount such as 450\\.00\\.`));
  });
});

describe("fetchShopBills", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  const { signal } = new AbortController();

  it("asks for the row's bills and gives them", async () => {
    const bills = { rows: [], parts: [] };
    const fetch = vi.fn(async () => Response.json(bills));
    vi.stubGlobal("fetch", fetch);

    expect(await fetchShopBills("bill", signal)).toEqual(bills);
    expect(fetch).toHaveBeenCalledWith("/transactions/bills?row=bill", {
      signal: expect.any(AbortSignal),
      redirect: "error",
    });
  });

  /** A server that never answers. The request only ends when it's given up on. */
  function silenceServer() {
    vi.stubGlobal("fetch", (_address: string, { signal: request }: { signal: AbortSignal }) =>
      new Promise((_answer, giveUp) => {
        request.addEventListener("abort", () => giveUp(new DOMException("Aborted", "AbortError")));
      }),
    );
  }

  it("gives up after 15 seconds with no answer", async () => {
    vi.useFakeTimers();
    silenceServer();
    const settled = vi.fn();
    const read = fetchShopBills("bill", signal).then(settled);

    await vi.advanceTimersByTimeAsync(14_999);
    expect(settled).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await read;
    expect(settled).toHaveBeenCalledWith(null);
  });

  it("gives up as the form closes", async () => {
    silenceServer();
    const form = new AbortController();
    const read = fetchShopBills("bill", form.signal);

    form.abort();
    expect(await read).toBeNull();
  });

  it.each<[string, () => Promise<Response>]>([
    ["a failed read", async () => Response.json(null, { status: 500 })],
    ["no connection, a time limit or a redirect to log in", async () => { throw new TypeError("Load failed"); }],
    ["a page in place of the bills", async () => new Response("<html>")],
  ])("gives null for %s", async (_name, reply) => {
    vi.stubGlobal("fetch", vi.fn(reply));

    expect(await fetchShopBills("bill", signal)).toBeNull();
  });
});
