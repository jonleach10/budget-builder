import { CircleAlert, CircleMinus } from "lucide-react";
import { monthName } from "@/features/budget/months";
import { cn } from "@/lib/utils";
import {
  MANUAL_LABEL,
  partsText,
  rowsText,
  SORTED_PARTS,
  sortedOfCounted,
  splitLabel,
  type AutoShare,
  type MonthShare,
  type SharePercents,
} from "./autoShare";

const TITLE_ID = "sorted-automatically-title";

const HINT =
  "The share of categorized Spending rows that got their category from a rule, a past category or the bank type, not from you. Rows in review aren't counted.";

/** Each part's color. Chosen by You is the empty track, so it has none. */
const PART_COLOR: Record<(typeof SORTED_PARTS)[number]["key"], string> = {
  rule: "bg-chart-1",
  pastCategory: "bg-chart-2",
  bankType: "bg-chart-5",
};

function emptyMonthText(current: boolean): string {
  return current
    ? "Nothing to count yet. No Spending rows have a category yet."
    : "Nothing to count. No Spending rows have a category.";
}

function SplitBar({
  percents,
  label,
  thin = false,
}: {
  percents: SharePercents;
  /** Leave out where the parts are written beside the bar. */
  label?: string;
  thin?: boolean;
}) {
  return (
    <div
      {...(label === undefined
        ? { "aria-hidden": true }
        : { role: "img", "aria-label": label })}
      className={cn(
        "flex gap-0.5 overflow-hidden rounded-full bg-muted",
        thin ? "h-1.5 min-w-24" : "h-2",
      )}>
      {SORTED_PARTS.map(({ key }) =>
        percents[key] === 0 ? null : (
          <span
            key={key}
            className={cn("h-full", PART_COLOR[key])}
            style={{ width: `${percents[key]}%` }}
          />
        ),
      )}
    </div>
  );
}

function NothingToCount({ reason }: { reason: string }) {
  return (
    <div className="flex items-start gap-2.5 text-moon-mist">
      <CircleMinus
        className="mt-0.5 size-4 shrink-0 text-muted-foreground"
        aria-hidden="true"
      />
      <div>
        <p className="text-body-sm font-medium text-ice-highlight">
          Nothing to count yet
        </p>
        <p className="mt-1 text-caption text-muted-foreground">{reason}</p>
      </div>
    </div>
  );
}

function ThisMonth({ share }: { share: MonthShare }) {
  const { month, percents } = share;
  return (
    <div className="grid gap-x-8 gap-y-4 p-4 md:px-6 md:pt-0 md:pb-6 @3xl:grid-cols-[220px_minmax(0,1fr)]">
      <div>
        <p className="text-caption text-muted-foreground">{monthName(month)}</p>
        {percents === null ? (
          <div className="mt-2.5">
            <NothingToCount
              reason={`No Spending rows posted in ${monthName(month)} have a category yet.`}
            />
          </div>
        ) : (
          <>
            <p className="mt-1.5 text-heading font-medium text-ice-highlight tabular-nums">
              {percents.sorted}%
            </p>
            <p className="mt-1 text-caption text-muted-foreground">
              {sortedOfCounted(share, true)}
            </p>
          </>
        )}
      </div>
      {percents !== null && (
        <div className="@3xl:pt-5.5">
          <SplitBar percents={percents} label={splitLabel(month, percents)} />
          <div className="mt-3.5 grid grid-cols-2 gap-x-4 gap-y-3 @xl:grid-cols-4">
            {[
              ...SORTED_PARTS.map(({ key, label }) => ({
                label,
                value: percents[key],
                swatch: PART_COLOR[key],
              })),
              { label: MANUAL_LABEL, value: percents.manual, swatch: null },
            ].map(({ label, value, swatch }) => (
              <div key={label} className="flex min-w-0 flex-col gap-0.5">
                <span className="inline-flex items-center gap-1.5 text-caption text-moon-mist">
                  <span
                    aria-hidden="true"
                    className={cn(
                      "size-2 shrink-0 rounded-xs",
                      swatch ?? "shadow-[inset_0_0_0_1px_var(--color-muted-foreground)]",
                    )}
                  />
                  <span>{label}</span>
                </span>
                <span className="pl-3.5 text-body-sm font-medium tabular-nums">
                  {value}%
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function SoFar() {
  return <span className="ml-2 text-caption text-muted-foreground">so far</span>;
}

function MonthTable({ months }: { months: readonly MonthShare[] }) {
  return (
    <div className="hidden overflow-x-auto md:block">
      <table className="w-full min-w-[720px] text-body-sm">
        <caption className="sr-only">Share sorted automatically, by month</caption>
        <thead className="bg-background text-left text-caption text-muted-foreground">
          <tr className="border-b border-border">
            <th scope="col" className="py-2.5 pr-4 pl-6 font-medium">
              Month
            </th>
            <th scope="col" className="px-4 py-2.5 text-right font-medium">
              Sorted
            </th>
            <th scope="col" className="w-40 px-4 py-2.5 font-medium">
              <span className="sr-only">Split</span>
            </th>
            {SORTED_PARTS.map(({ label }) => (
              <th key={label} scope="col" className="px-4 py-2.5 text-right font-medium">
                {label}
              </th>
            ))}
            <th scope="col" className="py-2.5 pr-6 pl-4 text-right font-medium">
              Rows Counted
            </th>
          </tr>
        </thead>
        <tbody>
          {months.map((share, index) => {
            const current = index === 0;
            const { month, percents } = share;
            return (
              <tr
                key={month}
                className={cn(
                  "border-b border-border last:border-b-0",
                  current && "bg-frost-wash",
                )}>
                <td className="py-2 pr-4 pl-6 whitespace-nowrap">
                  {monthName(month)}
                  {current && <SoFar />}
                </td>
                {percents === null ? (
                  <td colSpan={6} className="py-2 pr-6 pl-4 text-muted-foreground">
                    {emptyMonthText(current)}
                  </td>
                ) : (
                  <>
                    <td className="px-4 py-2 text-right tabular-nums">
                      {percents.sorted}%
                    </td>
                    <td className="px-4 py-2">
                      <SplitBar percents={percents} thin />
                    </td>
                    {SORTED_PARTS.map(({ key }) => (
                      <td key={key} className="px-4 py-2 text-right tabular-nums">
                        {percents[key]}%
                      </td>
                    ))}
                    <td className="py-2 pr-6 pl-4 text-right tabular-nums">
                      {share.counted.toLocaleString("en-US")}
                    </td>
                  </>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function MonthList({ months }: { months: readonly MonthShare[] }) {
  return (
    <ul className="md:hidden" aria-label="Share sorted automatically, by month">
      {months.map((share, index) => {
        const current = index === 0;
        const { month, percents } = share;
        return (
          <li key={month} className="flex flex-col gap-1.5 border-t border-border px-4 py-3">
            <div className="flex items-baseline justify-between gap-3 text-body-sm">
              <span>
                {monthName(month)}
                {percents === null ? (
                  current && <SoFar />
                ) : (
                  <span className="ml-2 text-caption text-muted-foreground">
                    {rowsText(share.counted)}
                    {current && " so far"}
                  </span>
                )}
              </span>
              {percents === null ? (
                <span className="text-muted-foreground">Nothing to count</span>
              ) : (
                <span className="font-medium tabular-nums">{percents.sorted}%</span>
              )}
            </div>
            {percents !== null && <SplitBar percents={percents} thin />}
            <p className="text-caption text-muted-foreground tabular-nums">
              {percents === null
                ? `No Spending rows have a category${current ? " yet" : ""}.`
                : partsText(percents)}
            </p>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * How much of the owner's categorized spending the app sorted on its own, last
 * on Rules and always open. On a phone, the heading sits outside the card, as
 * the rule groups' do.
 */
export function AutoShareSection({ share }: { share: AutoShare | null }) {
  return (
    <section
      aria-labelledby={TITLE_ID}
      className="flex flex-col gap-3 md:gap-0 md:overflow-hidden md:rounded-2xl md:bg-card md:shadow-glass">
      <div className="space-y-0.5 md:px-6 md:pt-5 md:pb-4">
        <h2 id={TITLE_ID} className="text-body font-medium text-ice-highlight">
          Sorted Automatically
        </h2>
        <p className="max-w-[640px] text-caption text-muted-foreground">{HINT}</p>
      </div>
      {share === null ? (
        <p className="flex items-start gap-2.5 text-body-sm text-ember-glow md:px-6 md:pb-5">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>The share can&apos;t be loaded. Reload the page to try again.</span>
        </p>
      ) : !share.anyCounted ? (
        <div className="rounded-2xl bg-card p-4 shadow-glass md:rounded-none md:bg-transparent md:px-6 md:pt-0 md:pb-6 md:shadow-none">
          <NothingToCount reason="No Spending rows from the last 12 months have a category. The share shows here once they do." />
        </div>
      ) : (
        <div className="@container overflow-hidden rounded-2xl bg-card shadow-glass md:rounded-none md:bg-transparent md:shadow-none">
          <ThisMonth share={share.months[0]} />
          <h3 className="border-t border-border px-4 pt-3 pb-1 text-body-sm font-medium text-moon-mist md:px-6 md:pb-2.5">
            Last 12 Months
          </h3>
          <MonthTable months={share.months} />
          <MonthList months={share.months} />
        </div>
      )}
    </section>
  );
}
