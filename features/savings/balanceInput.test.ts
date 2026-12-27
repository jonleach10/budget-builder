import { describe, expect, it } from "vitest";
import { checkBalance, ownersToday } from "./balanceInput";

const TODAY = "2026-11-08";
const check = (date: string, amount: string, currency = "EUR") =>
  checkBalance({ date, amount }, { currency, today: TODAY });

describe("checkBalance", () => {
  it.each([
    ["9,850.00", 985_000],
    ["9850", 985_000],
    [" 9850.5 ", 985_050],
    ["0", 0],
    ["-120.30", -12_030],
    ["10,000,000.00", 1_000_000_000],
  ])("reads %j, for euros too in the style the screen shows", (amount, amountMinor) => {
    expect(check("2026-10-31", amount)).toEqual({
      ok: true,
      balance: { on: "2026-10-31", amountMinor },
    });
  });

  it("takes today, and refuses a day after it beside the date", () => {
    expect(check(TODAY, "1")).toMatchObject({ ok: true });
    expect(check("2026-11-09", "1")).toEqual({
      ok: false,
      errors: { date: "That date is after today. Enter today or an earlier date." },
    });
  });

  it.each(["", "2026-02-30", "10/31/2026", "0202-10-20", "1999-12-31"])("asks for a date in place of %j", (date) => {
    expect(check(date, "1")).toEqual({ ok: false, errors: { date: "Enter a date." } });
  });

  it("takes the first day there can be", () => {
    expect(check("2000-01-01", "1")).toMatchObject({ ok: true });
  });

  it.each(["", "9.850,00", "12.345", "lots"])("asks for an amount in place of %j", (amount) => {
    expect(check("2026-10-31", amount)).toEqual({
      ok: false,
      errors: { amount: "Enter an amount such as 9,850.00." },
    });
  });

  it.each(["10,000,000.01", "-10,000,000.01", "99999999999999999999"])("refuses %s as too large", (amount) => {
    expect(check("2026-10-31", amount)).toEqual({
      ok: false,
      errors: { amount: "Enter an amount from -10,000,000.00 to 10,000,000.00." },
    });
  });

  it("says what's wrong with both at once", () => {
    expect(check("", "")).toEqual({
      ok: false,
      errors: { date: "Enter a date.", amount: "Enter an amount such as 9,850.00." },
    });
  });
});

it("gives the owner's day by the clock of their device, not in UTC", () => {
  // Read by its local parts, which stay the same in any time zone.
  expect(ownersToday(new Date(2026, 0, 5, 0, 30))).toBe("2026-01-05");
  expect(ownersToday(new Date(2026, 11, 31, 23, 59))).toBe("2026-12-31");
});
