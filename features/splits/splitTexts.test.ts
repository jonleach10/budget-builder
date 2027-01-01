import { describe, expect, it } from "vitest";
import { openSplitForm, type DraftPart } from "./splitForm";
import {
  addOfferedLabel,
  billsText,
  offeredText,
  overText,
  partTitle,
  removeText,
  splitRemovedNotice,
  splitSavedNotice,
  suggestedText,
} from "./splitTexts";

const BILL = { id: "bill", postedOn: "2026-12-16", amount: { minor: -3796, currency: "USD" } };
const NOTES = {
  name: "Paper Notes",
  amount: { minor: -199, currency: "USD" },
  type: "spending",
  category: "shopping",
};
const draft = (name: string) => ({ name }) as DraftPart;

describe("where a part comes from", () => {
  it("names one or two bills, with the year when it's another one", () => {
    expect(suggestedText(["2026-11-14", "2026-10-15", "2026-09-14"], BILL)).toBe(
      "Suggested: on the Nov 14 and Oct 15 bills",
    );
    expect(suggestedText(["2025-12-15"], BILL)).toBe("Suggested: on the Dec 15, 2025 bill");
  });

  it("gives an offered part's price with no sign, in its own currency", () => {
    expect(offeredText(NOTES, ["2026-11-14"], BILL)).toBe("Seen once: Paper Notes, $1.99 on Nov 14");
    expect(
      offeredText(
        { ...NOTES, name: null, amount: { minor: -500, currency: "EUR" } },
        ["2026-11-14", "2025-11-14"],
        BILL,
      ),
    ).toBe("Seen before: a part with no label, €5.00 on Nov 14 and Nov 14, 2025");
    expect(addOfferedLabel(NOTES)).toBe("Add Paper Notes, $1.99");
  });
});

describe("what names a part", () => {
  it("is its place and its label", () => {
    expect(partTitle(draft(" Paper Notes "), 1)).toBe("part 2, Paper Notes");
    expect(partTitle(draft(" "), 0)).toBe("part 1");
  });

  it("points at the one that's the amount over", () => {
    const over = { minor: -499, currency: "USD" };

    expect(overText(draft("Sky Chart"), 3, over)).toBe(
      "Sky Chart is $4.99. Remove it if it's no longer on the bill.",
    );
    expect(overText(draft(""), 3, over)).toContain("Part 4 is $4.99.");
  });
});

describe("what the form says about the earlier bills", () => {
  const trips = { choices: [], stored: {}, forNew: null };
  const form = { ...openSplitForm(BILL, null, []), trips };
  const edit = { ...openSplitForm(BILL, [], []), trips };

  it("tells reading from failing from having filled something in", () => {
    expect(billsText(form, "loading")).toBe(
      "Looking at earlier bills from this shop... Every part gets the row's trip, if it has one.",
    );
    expect(billsText(form, "failed")).toBe(
      "Earlier bills can't be loaded, so nothing is suggested. You can still split this row by hand. Trips can't be loaded either. Every part gets the row's trip, if it has one.",
    );
    expect(billsText(form, "ready")).toBeNull();
    expect(billsText({ ...form, filledIn: 1 }, "ready")).toContain("Filled in 1 part from");
    expect(billsText({ ...form, filledIn: 2 }, "ready")).toContain("Filled in 2 parts from");
  });

  it("says that trips can't be loaded when only the bills could be", () => {
    const [noTrips, editNoTrips] = [{ ...form, trips: null }, { ...edit, trips: null }];

    expect(billsText({ ...noTrips, filledIn: 2 }, "ready")).toBe(
      "Filled in 2 parts from earlier bills. Check before you save. Trips can't be loaded. Every part gets the row's trip, if it has one.",
    );
    expect(billsText(noTrips, "ready")).toBe(
      "Trips can't be loaded. Every part gets the row's trip, if it has one.",
    );
    expect(billsText(editNoTrips, "ready")).toBe(
      "Trips can't be loaded. Each part keeps its trip, and a new part gets the one that all of them share.",
    );
  });

  it("says less on a row that's split already, where nothing is suggested", () => {
    expect(billsText(edit, "loading")).toBe("Loading trips...");
    expect(billsText(edit, "ready")).toBeNull();
    expect(billsText(edit, "failed")).toBe(
      "Earlier bills can't be loaded, so a label doesn't fill in its category. Trips can't be loaded either. Each part keeps its trip, and a new part gets the one that all of them share.",
    );
  });
});

it("says what was saved, and what goes with a removed split", () => {
  expect(splitSavedNotice("Dec 16", 4, false)).toBe("The row from Dec 16 was split into 4 parts.");
  expect(splitSavedNotice("Dec 16", 4, true)).toBe("The split of the row from Dec 16 was saved.");
  expect(splitRemovedNotice("Dec 16")).toContain("It needs review again.");
});

it("says what a removed split takes with it, and that the row leaves its trips when they differ", () => {
  const text =
    "This deletes all 3 parts, with their labels and categories. The row goes back to the Review Inbox as Spending with no category.";
  const trip = { tripId: "lake", tripCategoryId: null };
  const trips = { choices: [], stored: { a: trip }, forNew: null };

  expect(removeText(3, { ...trips, stored: {} })).toBe(text);
  expect(removeText(3, { ...trips, forNew: trip })).toBe(text);
  expect(removeText(3, trips)).toBe(
    `${text} Its parts aren't all in the same trip, so the row won't be in one.`,
  );
  // Not read yet, or not readable.
  expect(removeText(3, null)).toBe(
    `${text} If its parts aren't all in the same trip, the row won't be in one.`,
  );
});
