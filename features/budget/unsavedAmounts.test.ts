import { beforeEach, describe, expect, it } from "vitest";
import { forgetSaved, keepUnsaved, unsavedAmounts } from "./unsavedAmounts";

const STORED = { "cat-dining": "200.00", "cat-gas": "" };

describe("unsavedAmounts", () => {
  beforeEach(() => {
    keepUnsaved("2026-10", "US", {});
  });

  it("gives back what was typed for that month and country", () => {
    keepUnsaved("2026-10", "US", { "cat-dining": "250", "cat-gas": "abc" });

    expect(unsavedAmounts("2026-10", "US", STORED)).toEqual({ "cat-dining": "250", "cat-gas": "abc" });
  });

  it.each([
    ["another month", "2026-09", "US"],
    ["the other country", "2026-10", "DE"],
  ])("gives nothing for %s", (_, month, country) => {
    keepUnsaved("2026-10", "US", { "cat-dining": "250" });

    expect(unsavedAmounts(month, country, STORED)).toEqual({});
  });

  it("keeps a cleared amount, which a save stores as 0", () => {
    keepUnsaved("2026-10", "US", { "cat-dining": "" });

    expect(unsavedAmounts("2026-10", "US", STORED)).toEqual({ "cat-dining": "" });
  });

  it("drops an amount that's stored by now", () => {
    keepUnsaved("2026-10", "US", { "cat-dining": "200.00", "cat-gas": "90" });

    expect(unsavedAmounts("2026-10", "US", STORED)).toEqual({ "cat-gas": "90" });
  });

  it("drops a category that isn't on the screen, such as another owner's", () => {
    keepUnsaved("2026-10", "US", { "cat-gone": "50" });

    expect(unsavedAmounts("2026-10", "US", STORED)).toEqual({});
  });

  it("forgets what a save sent, and keeps what was typed since", () => {
    keepUnsaved("2026-10", "US", { "cat-dining": "260", "cat-gas": "90" });
    forgetSaved("2026-10", "US", { "cat-dining": "250", "cat-gas": "90" });

    expect(unsavedAmounts("2026-10", "US", STORED)).toEqual({ "cat-dining": "260" });
  });

  it("forgets what was typed once no edit is left", () => {
    keepUnsaved("2026-10", "US", { "cat-dining": "250" });
    keepUnsaved("2026-10", "US", {});

    expect(unsavedAmounts("2026-10", "US", STORED)).toEqual({});
  });
});
