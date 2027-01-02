import { beforeEach, describe, expect, it, vi } from "vitest";
import { withoutSent, type AmountEdits } from "./amountEdits";
import { afterAnswer, keepUnsaved, unsavedAmounts, whileShown } from "./unsavedAmounts";

const STORED = { "cat-dining": "200.00", "cat-gas": "" };

const keep = (edits: AmountEdits, stored: AmountEdits = STORED) =>
  keepUnsaved("2026-10", "US", edits, stored);
const comingBack = (stored: AmountEdits = STORED) => unsavedAmounts("2026-10", "US", stored, "USD");
const back = (edits: AmountEdits) => ({ edits, replaced: {} });

beforeEach(() => {
  keep({});
});

describe("unsavedAmounts", () => {
  it("gives back what was typed for that month and country", () => {
    keep({ "cat-dining": "250", "cat-gas": "abc" });

    expect(comingBack()).toEqual(back({ "cat-dining": "250", "cat-gas": "abc" }));
  });

  it.each([
    ["another month", "2026-09", "US"],
    ["the other country", "2026-10", "DE"],
  ])("gives nothing for %s", (_, month, country) => {
    keep({ "cat-dining": "250" });

    expect(unsavedAmounts(month, country, STORED, "USD")).toEqual(back({}));
  });

  it("keeps a cleared amount, which a save stores as 0", () => {
    keep({ "cat-dining": "" });

    expect(comingBack()).toEqual(back({ "cat-dining": "" }));
  });

  it("drops an amount that's stored by now", () => {
    keep({ "cat-dining": "200.00", "cat-gas": "90" });

    expect(comingBack()).toEqual(back({ "cat-gas": "90" }));
  });

  it("drops a category that isn't on the screen, such as another owner's", () => {
    keep({ "cat-gone": "50" });

    expect(comingBack()).toEqual(back({}));
  });

  it("forgets what was typed once no edit is left", () => {
    keep({ "cat-dining": "250" });
    keep({});

    expect(comingBack()).toEqual(back({}));
  });
});

describe("an amount another device has changed since", () => {
  it("isn't put back to what was typed, and is named with that", () => {
    keep({ "cat-dining": "250", "cat-gas": "90" });

    expect(comingBack({ "cat-dining": "300.00", "cat-gas": "" })).toEqual({
      edits: { "cat-gas": "90" },
      replaced: { "cat-dining": "250" },
    });
  });

  it.each([
    ["the same amount was typed", "300"],
    ["the field was cleared", " "],
  ])("needs no word when %s", (_, text) => {
    keep({ "cat-dining": text });

    expect(comingBack({ "cat-dining": "300.00" })).toEqual(back({}));
  });
});

describe("afterAnswer", () => {
  it("forgets what a save stored, and keeps what was typed since beside the new amount", () => {
    keep({ "cat-dining": "260", "cat-gas": "90" });
    afterAnswer(
      "2026-10",
      "US",
      (edits) => withoutSent(edits, { "cat-dining": "250", "cat-gas": "90" }),
      { "cat-dining": "250.00", "cat-gas": "90.00" },
    );

    expect(comingBack({ "cat-dining": "250.00", "cat-gas": "90.00" })).toEqual(back({ "cat-dining": "260" }));
  });

  it("goes to the screen that shows the month, and to what's kept once that's left", () => {
    const screen = vi.fn();
    const empty = () => ({});
    keep({ "cat-dining": "250" });
    const leave = whileShown("2026-10", "US", screen);

    afterAnswer("2026-10", "US", empty, { "cat-gas": "40.00" });
    expect(screen).toHaveBeenCalledExactlyOnceWith(empty, { "cat-gas": "40.00" });
    expect(comingBack()).toEqual(back({ "cat-dining": "250" }));

    leave();
    afterAnswer("2026-10", "US", empty);
    expect(screen).toHaveBeenCalledOnce();
    expect(comingBack()).toEqual(back({}));
  });

  it("keeps going to the newer of two screens when the older one leaves last", () => {
    const [older, newer] = [vi.fn(), vi.fn()];
    const leaveOlder = whileShown("2026-10", "US", older);
    const leaveNewer = whileShown("2026-10", "US", newer);
    leaveOlder();

    afterAnswer("2026-10", "US", () => ({}));
    expect([older, newer].map((screen) => screen.mock.calls.length)).toEqual([0, 1]);
    leaveNewer();
  });
});
