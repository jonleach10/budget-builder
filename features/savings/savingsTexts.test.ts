import { describe, expect, it } from "vitest";
import type { SavingsEntryLine } from "./savingsLines";
import {
  balanceText,
  changedText,
  deletedText,
  deleteText,
  replacesText,
  savedText,
  takenText,
} from "./savingsTexts";

const text = (on: string, amountMinor: number) =>
  balanceText({ on, amountMinor }, "EUR", "2026-11-08");

function line(on: string, amountMinor: number): SavingsEntryLine {
  return { id: on, on, amount: { minor: amountMinor, currency: "EUR" }, ...text(on, amountMinor) };
}

const [OCT_1, MAR_31] = [line("2026-10-01", 985_000), line("2026-03-31", 720_415)];

/** The strings the owner approved are written out, so a changed word shows here. */
describe("what the dialogs and notices say", () => {
  it("names a balance by its day and amount, with the year when it isn't this one", () => {
    expect(replacesText(OCT_1)).toBe("Oct 1 already has a balance of €9,850.00. Saving replaces it.");
    expect(replacesText(text("2025-10-01", -500))).toBe(
      "Oct 1, 2025 already has a balance of -€5.00. Saving replaces it.",
    );
    expect(takenText(OCT_1)).toBe(
      "Oct 1 already has a balance of €9,850.00. Delete it first, or enter another date.",
    );
    expect(savedText(OCT_1)).toBe("The Oct 1 balance of €9,850.00 is saved.");
    expect(deletedText(OCT_1)).toBe("The Oct 1 balance of €9,850.00 was deleted.");
  });

  it.each([
    [text("2026-10-02", 958_000), "is now €9,580.00 on Oct 2."],
    [text("2026-10-01", 958_000), "is now €9,580.00."],
    [text("2026-10-02", 985_000), "is now on Oct 2."],
  ])("names the old balance and says what changed, and only that", (now, said) => {
    expect(changedText("Commerzbank Savings", OCT_1, now)).toBe(
      `The Oct 1 balance of €9,850.00 ${said} Month-ends for Commerzbank Savings are updated.`,
    );
  });

  it("claims no change when there's none, as after a late reply", () => {
    expect(changedText("Commerzbank Savings", OCT_1, OCT_1)).toBe(
      "The Oct 1 balance of €9,850.00 is saved.",
    );
  });
});

describe("the question before a delete", () => {
  const ACCOUNT = { name: "Commerzbank Savings", bankGives: false };
  const GONE = "This deletes the balance you entered for Commerzbank Savings on Oct 1: €9,850.00.";

  it("names the entry that takes over", () => {
    expect(deleteText({ ...ACCOUNT, entries: [OCT_1, MAR_31] }, OCT_1)).toBe(
      `${GONE} Month-ends then come from your Mar 31 entry.`,
    );
  });

  it("names the nearest of several, and the newer of two as near", () => {
    const entries = [line("2026-10-03", 1), OCT_1, line("2026-09-29", 1), MAR_31];

    expect(deleteText({ ...ACCOUNT, entries }, OCT_1)).toBe(
      `${GONE} Month-ends then come from your Oct 3 entry.`,
    );
  });

  it("says when the account is left with no balance", () => {
    expect(deleteText({ ...ACCOUNT, entries: [OCT_1] }, OCT_1)).toBe(
      `${GONE} It's the only one, so Commerzbank Savings has no balance until you enter another.`,
    );
  });

  it("names the bank for an account whose statements carry a balance", () => {
    const account = { ...ACCOUNT, bankGives: true };

    expect(deleteText({ ...account, entries: [OCT_1] }, OCT_1)).toBe(
      `${GONE} Month-ends then come from the bank.`,
    );
    expect(deleteText({ ...account, entries: [OCT_1, MAR_31] }, OCT_1)).toBe(
      `${GONE} Month-ends then come from the bank and your other entries.`,
    );
  });
});
