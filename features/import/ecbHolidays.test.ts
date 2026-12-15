import { describe, expect, it } from "vitest";
import { easterSunday, isEcbHoliday } from "./ecbHolidays";

describe("easterSunday", () => {
  it.each([
    [2002, "2002-03-31"],
    [2019, "2019-04-21"],
    [2024, "2024-03-31"],
    [2025, "2025-04-20"],
    [2026, "2026-04-05"],
    [2027, "2027-03-28"],
    [2038, "2038-04-25"],
  ])("is right for %i", (year, date) => {
    expect(easterSunday(year)).toBe(date);
  });
});

describe("isEcbHoliday", () => {
  it.each([
    "2026-01-01",
    "2026-04-03",
    "2026-04-06",
    "2026-05-01",
    "2026-12-25",
    "2026-12-26",
    "2025-04-18",
    "2025-04-21",
  ])("is true on %s", (date) => {
    expect(isEcbHoliday(date)).toBe(true);
  });

  it.each([
    // Days near the holidays, which have a rate.
    "2026-04-02",
    "2026-04-07",
    "2026-12-24",
    "2026-12-31",
    "2026-01-02",
    // Holy Thursday and Whit Monday aren't closing days.
    "2025-04-17",
    "2025-06-09",
    // Before 2002 the closing days differed, so nothing counts.
    "2001-12-25",
    "2001-05-01",
  ])("is false on %s", (date) => {
    expect(isEcbHoliday(date)).toBe(false);
  });
});
