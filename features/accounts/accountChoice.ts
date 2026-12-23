import { monthName, shortMonthName } from "@/features/budget/months";
import { accountHref } from "./accountParams";
import type { PeriodControl } from "./accountScreenData";
import { monthsBetween, type MonthRange, type PeriodChoice } from "./period";

/** The account and period chosen on the Account page, which name the page to open. */
export type AccountChoice = { accountId: string; period: PeriodChoice };

export function choiceHref({ accountId, period }: AccountChoice): string {
  return accountHref(accountId, period);
}

type MonthOption = {
  month: string;
  label: string;
  /** Such as "Sep 2026", for a phone. */
  shortLabel: string;
};

type MonthFields = {
  /** The months From and To show. */
  range: MonthRange;
  /** What both offer. */
  months: MonthOption[];
};

/**
 * From and To for a period, which may be one whose page hasn't arrived. They
 * offer every month from the account's first with rows to this month, plus the
 * period's own months if they're outside that. All Months shows the first and
 * last months of the account on the page, since another account's aren't known
 * until its page arrives.
 */
export function monthFields(
  { span, thisMonth }: Pick<PeriodControl, "span" | "thisMonth">,
  period: PeriodChoice,
): MonthFields {
  const range = period.kind === "all" ? span : { from: period.from, to: period.to };
  const months = [
    ...new Set([
      ...monthsBetween({
        from: span.from,
        to: span.to > thisMonth ? span.to : thisMonth,
      }),
      range.from,
      range.to,
    ]),
  ].sort();

  return {
    range,
    months: months.map((month) => ({
      month,
      label: monthName(month),
      shortLabel: `${shortMonthName(month)} ${month.slice(0, 4)}`,
    })),
  };
}

/** A From after To moves To up to it, so a range is never reversed. */
export function withFrom({ to }: MonthRange, month: string): PeriodChoice {
  return { kind: "range", from: month, to: month > to ? month : to };
}

/** A To before From moves From back to it. */
export function withTo({ from }: MonthRange, month: string): PeriodChoice {
  return { kind: "range", from: month < from ? month : from, to: month };
}
