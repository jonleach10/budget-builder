import { describe, expect, it } from "vitest";
import {
  copyButtonText,
  deletedCategoryText,
  newerAmountText,
  reviewText,
  saveButtonText,
  waitingText,
} from "./screenText";

describe("reviewText", () => {
  it("says when nothing needs review", () => {
    expect(reviewText(0)).toBe("No rows need review.");
  });

  it("names the budget totals, because Net Saved can include these rows", () => {
    expect(reviewText(1)).toBe(
      "1 row needs review and isn't in the budget totals.",
    );
    expect(reviewText(1200)).toBe(
      "1,200 rows need review and aren't in the budget totals.",
    );
  });

  it("names these totals on a page that isn't a budget", () => {
    expect(reviewText(0, "these totals")).toBe("No rows need review.");
    expect(reviewText(1, "these totals")).toBe(
      "1 row needs review and isn't in these totals.",
    );
    expect(reviewText(4, "these totals")).toBe(
      "4 rows need review and aren't in these totals.",
    );
  });
});

describe("saveButtonText", () => {
  it("is busy only while a save runs", () => {
    expect(saveButtonText("save")).toBe("Saving...");
    expect(saveButtonText("copy")).toBe("Save Budget");
    expect(saveButtonText(null)).toBe("Save Budget");
  });
});

describe("copyButtonText", () => {
  it("is busy only while a copy runs", () => {
    expect(copyButtonText("copy", "September 2026")).toBe("Copying...");
    expect(copyButtonText("save", "September 2026")).toBe(
      "Copy September 2026",
    );
    expect(copyButtonText(null, "September 2026")).toBe("Copy September 2026");
  });
});

describe("deletedCategoryText", () => {
  it("names the category and what was typed for it", () => {
    expect(deletedCategoryText("Pets", " 1,200 ")).toBe(
      "Pets was deleted, so the amount typed for it (1,200) isn't saved.",
    );
  });
});

describe("newerAmountText", () => {
  it("names the category and what was typed for it", () => {
    expect(newerAmountText("Gas", " 90 ")).toBe(
      "Gas has a newer saved amount, so the one typed for it (90) isn't saved.",
    );
  });
});

describe("waitingText", () => {
  it.each([
    [1, "1 amount typed here earlier isn't saved yet."],
    [2, "2 amounts typed here earlier aren't saved yet."],
  ])("counts %i", (count, text) => {
    expect(waitingText(count)).toBe(text);
  });
});
