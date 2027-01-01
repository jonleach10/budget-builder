"use client";

import { useState } from "react";
import { OutlineButton } from "@/components/ui/action-buttons";
import type { SavingsTrend } from "@/features/savings/savingsChart";
import { LineChart } from "./LineChart";
import { sideBySide, type ChartFigures, type ChartLayout } from "./lineChartLayout";

/** A month with no figure shows its label, such as Needs Review, not $0.00. */
export function TrendTable({
  layout,
  caption = "Income and spending by month",
}: {
  layout: ChartFigures;
  caption?: string;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-body-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-background text-caption text-muted-foreground">
          <tr className="border-b border-border">
            <th scope="col" className="py-2.5 pr-2 pl-4 text-left font-medium md:pl-6">
              Month
            </th>
            {layout.series.map(({ key, label }) => (
              <th
                key={key}
                scope="col"
                className="px-2 py-2.5 text-right font-medium last:pr-4 md:last:pr-6">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {layout.columns.map(({ name, readouts }) => (
            <tr key={name} className="border-b border-border last:border-b-0">
              <th
                scope="row"
                className="py-2.5 pr-2 pl-4 text-left font-normal md:pl-6">
                {name}
              </th>
              {readouts.map(({ key, value }) => (
                <td
                  key={key}
                  className="px-2 py-2.5 text-right tabular-nums last:pr-4 md:last:pr-6">
                  {value}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * The same figures on a phone, where a month and four amounts don't fit side by side. An
 * amount too long for its half goes under its name, whole.
 */
export function TrendMonths({ layout, caption }: { layout: ChartFigures; caption: string }) {
  return (
    <ul aria-label={caption} className="divide-y divide-border border-t border-border">
      {layout.columns.map(({ name, readouts }) => (
        <li key={name} className="px-4 py-3">
          <p className="text-body-sm text-foreground">{name}</p>
          <dl className="mt-1.5 grid grid-cols-2 gap-x-6 gap-y-1">
            {readouts.map(({ key, label, value }) => (
              <div key={key} className="flex flex-wrap items-baseline justify-between gap-x-2">
                <dt className="text-caption text-muted-foreground">{label}</dt>
                <dd className="ml-auto text-right text-body-sm tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </li>
      ))}
    </ul>
  );
}

// Joins names as "A, B and C".
const NAMES = new Intl.ListFormat("en-GB");

/**
 * One table for both charts, and cards on a phone. The note is above them, because it says
 * what Savings and Brokerage are.
 */
function BothTables({ layout, savings }: { layout: ChartLayout; savings: SavingsTrend }) {
  const both = sideBySide(layout, savings.layout);
  const caption = `${NAMES.format(both.series.map(({ label }) => label))} by month`;
  return (
    <>
      <p className="max-w-[620px] px-4 pb-3 text-caption text-muted-foreground md:px-6">
        {savings.note}
      </p>
      <div className="hidden md:block">
        <TrendTable layout={both} caption={caption} />
      </div>
      <div className="md:hidden">
        <TrendMonths layout={both} caption={caption} />
      </div>
    </>
  );
}

export function TrendCard({
  layout,
  savings,
}: {
  layout: ChartLayout;
  savings: SavingsTrend | null;
}) {
  const [showTable, setShowTable] = useState(false);
  const table =
    savings === null ? (
      <TrendTable layout={layout} />
    ) : (
      <BothTables layout={layout} savings={savings} />
    );

  return (
    <section
      aria-label="12-month trend"
      className="overflow-hidden rounded-2xl bg-card shadow-glass">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 md:px-6 md:py-5">
        <h2 className="text-body font-medium text-ice-highlight">
          12-Month Trend
        </h2>
        <OutlineButton onClick={() => setShowTable(!showTable)}>
          {showTable ? "Show Chart" : "Show Table"}
        </OutlineButton>
      </div>
      {showTable ? (
        table
      ) : (
        <>
          <LineChart title="Income and Spending" layout={layout} />
          {savings !== null && (
            <div className="border-t border-border pt-4 md:pt-5">
              <LineChart
                title="Savings and Brokerage"
                note={savings.note}
                layout={savings.layout}
              />
            </div>
          )}
        </>
      )}
    </section>
  );
}
