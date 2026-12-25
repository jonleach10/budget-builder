import { expect } from "vitest";

/** The made-up bank text in what the fake clients say, in any case. */
const BANK_TEXT = /SAMPLE|SYNTHETIC|REWE|12\.50/i;

/** Exactly these failures were reported, by their codes, and none holds bank text. */
export function expectReports(reported: readonly unknown[], codes: readonly string[]): void {
  expect(reported.map((failure) => (failure as { code?: unknown }).code)).toEqual(codes);
  for (const failure of reported) {
    expect(failure).toBeInstanceOf(Error);
    const { name, message, stack, cause } = failure as Error;
    expect([name, message, stack, cause, JSON.stringify(failure)].join("\n")).not.toMatch(BANK_TEXT);
  }
}
