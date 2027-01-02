import type { FormEvent, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { glassField } from "@/components/ui/native-select";
import { FieldError } from "@/components/ui/notice";
import { Meter, RemainingAmount } from "@/features/budget/ScreenParts";
import { cn } from "@/lib/utils";
import type { TripPage, TripPageCategory } from "./tripPage";
import { PLAN_FORM_ID, type PlannedAmounts } from "./usePlannedAmounts";

/** What the trip spent, and what's left of its plan when it has one. */
export function TripSummary({
  summary: { spent, beside, hint, plan, countedRows },
}: Pick<TripPage, "summary">) {
  const stats: [string, ReactNode][] =
    plan === null
      ? [
          ["Spent", spent],
          ["Rows in the Total", countedRows],
        ]
      : [
          ["Planned", plan.planned],
          ["Spent", spent],
          ["Left", <RemainingAmount key="left" {...plan.left} />],
        ];
  return (
    <section
      aria-label="Trip total"
      className="@container rounded-2xl bg-card p-4 shadow-glass md:p-6">
      {/* Side by side where the card has room for both. The sidebar takes some of the window. */}
      <div className="flex flex-col gap-4 @2xl:flex-row @2xl:items-center @2xl:justify-between @2xl:gap-8">
        <div className="min-w-0 @2xl:flex-1">
          <p className="font-display text-subheading font-medium text-moon-mist md:text-heading-sm">
            <span className="text-ice-highlight">{spent}</span>
            {plan === null ? " spent " : " spent, "}
            <span className="text-ice-highlight">{beside}</span>.
          </p>
          {plan !== null && (
            <div className="mt-3 max-w-[360px]">
              <Meter {...plan.used} over={plan.left.over} />
            </div>
          )}
          <p className="mt-2 text-caption text-muted-foreground">{hint}</p>
        </div>
        <dl
          className={cn(
            "grid shrink-0 divide-border rounded-xl bg-frost-wash shadow-hairline",
            plan === null
              ? "grid-cols-2 divide-x"
              : // Three long amounts don't fit beside each other on the narrowest phones.
                "divide-y @xs:grid-cols-[repeat(3,auto)] @xs:divide-x @xs:divide-y-0",
          )}>
          {stats.map(([name, value]) => (
            <div key={name} className="min-w-0 px-2.5 py-2 md:px-3.5 md:py-2.5">
              <dt className="text-caption text-muted-foreground">{name}</dt>
              <dd className="text-body-sm font-medium text-foreground tabular-nums md:text-body">
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

type CardProps = {
  page: TripPage;
  planned: PlannedAmounts;
};

function None() {
  return <span className="text-muted-foreground">-</span>;
}

function PlannedField({
  category: { id, name },
  planned,
}: {
  category: TripPageCategory;
  planned: PlannedAmounts;
}) {
  if (id === null) return <None />;
  const error = planned.errorOf(id);
  return (
    <div className="flex flex-col items-end gap-1">
      <Input
        inputMode="decimal"
        autoComplete="off"
        placeholder="0.00"
        aria-label={`Planned for ${name}`}
        aria-invalid={error !== null}
        value={planned.textOf(id)}
        onChange={(event) => planned.type(id, event.target.value)}
        className={cn(
          glassField,
          "w-[120px] text-right tabular-nums md:h-8 md:w-28",
          error !== null && "ring-1 ring-ember-glow/25 ring-inset",
        )}
      />
      <FieldError message={error} />
    </div>
  );
}

function PlanFoot({ summary: { spent, plan } }: Pick<TripPage, "summary">) {
  return (
    <tfoot className="bg-frost-wash font-medium text-ice-highlight">
      <tr>
        <th scope="row" className="py-3 pr-2 pl-6 text-left font-medium">
          Total
        </th>
        <td className="px-2 py-3 text-right tabular-nums">{plan?.planned}</td>
        <td className={cn("px-2 py-3 text-right tabular-nums", plan === null && "pr-6")}>
          {spent}
        </td>
        {plan !== null && (
          <>
            <td className="px-2 py-3 text-right tabular-nums">
              <RemainingAmount {...plan.left} />
            </td>
            <td />
          </>
        )}
      </tr>
    </tfoot>
  );
}

function PlanTable({ page: { categories, summary }, planned }: CardProps) {
  const { plan } = summary;
  const head = "px-2 py-2.5 text-right font-medium";
  return (
    <div className="hidden overflow-x-auto md:block">
      <table className="w-full min-w-[640px] text-body-sm">
        <caption className="sr-only">Planned and spent by trip category</caption>
        <thead className="border-t border-border bg-background text-caption text-muted-foreground">
          <tr className="border-b border-border">
            <th scope="col" className="py-2.5 pr-2 pl-6 text-left font-medium">
              Trip Category
            </th>
            <th scope="col" className={cn(head, "w-36")}>
              Planned
            </th>
            <th scope="col" className={cn(head, "w-32", plan === null && "pr-6")}>
              Spent
            </th>
            {plan !== null && (
              <>
                <th scope="col" className={cn(head, "w-32")}>
                  Left
                </th>
                <th scope="col" className="w-36 py-2.5 pr-6 pl-2 text-left font-medium">
                  Used
                </th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {categories.map((category) => (
            <tr key={category.id ?? "none"} className="border-b border-border">
              <th
                scope="row"
                className="py-2.5 pr-2 pl-6 text-left font-normal [overflow-wrap:anywhere]">
                {category.name}
              </th>
              <td className="px-2 py-1.5 text-right">
                <PlannedField category={category} planned={planned} />
              </td>
              <td className={cn("px-2 py-1.5 text-right tabular-nums", plan === null && "pr-6")}>
                {category.spent}
              </td>
              {plan !== null && (
                <>
                  <td className="px-2 py-1.5 text-right tabular-nums">
                    {category.left === null ? <None /> : <RemainingAmount {...category.left} />}
                  </td>
                  <td className="py-1.5 pr-6 pl-2">
                    {category.used !== null && (
                      <Meter {...category.used} over={category.left?.over ?? false} />
                    )}
                  </td>
                </>
              )}
            </tr>
          ))}
        </tbody>
        <PlanFoot summary={summary} />
      </table>
    </div>
  );
}

function PlanCards({ page: { categories, summary }, planned }: CardProps) {
  const { plan } = summary;
  return (
    <ul className="divide-y divide-border border-t border-border text-body-sm md:hidden">
      {categories.map((category) => (
        <li key={category.id ?? "none"} className="flex flex-col gap-2 px-4 py-3">
          <div className="flex min-h-11 items-center justify-between gap-3">
            <span className="min-w-0 [overflow-wrap:anywhere]">{category.name}</span>
            {category.id !== null && (
              <span className="flex shrink-0 items-start gap-2">
                <span
                  aria-hidden="true"
                  className="flex h-11 items-center text-caption text-muted-foreground">
                  Planned
                </span>
                <PlannedField category={category} planned={planned} />
              </span>
            )}
          </div>
          {category.used !== null && (
            <Meter {...category.used} over={category.left?.over ?? false} />
          )}
          <div className="flex items-center justify-between gap-3 text-caption text-muted-foreground tabular-nums">
            <span>{`${category.spent} spent`}</span>
            {category.left !== null && <RemainingAmount {...category.left} suffix=" left" />}
          </div>
        </li>
      ))}
      <li className="flex flex-col gap-1 bg-frost-wash px-4 py-3">
        <div className="flex justify-between gap-3 font-medium text-ice-highlight tabular-nums">
          <span>Total</span>
          <span>{summary.spent}</span>
        </div>
        {plan !== null && (
          <div className="flex justify-between gap-3 text-caption text-muted-foreground tabular-nums">
            <span>{`${plan.planned} planned`}</span>
            <RemainingAmount {...plan.left} suffix=" left" />
          </div>
        )}
      </li>
    </ul>
  );
}

/** Spending by trip category, with each one's planned amount to type in. */
export function TripPlan({ page, planned }: CardProps) {
  const canPlan = page.categories.some(({ id }) => id !== null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    planned.save();
  }

  if (page.categories.length === 0) return null;
  return (
    <form id={PLAN_FORM_ID} noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
      <section
        aria-label="By trip category"
        className="overflow-hidden rounded-2xl bg-card shadow-glass">
        <h2 className="px-4 py-4 text-body font-medium text-ice-highlight md:px-6 md:py-5">
          By Trip Category
        </h2>
        <PlanTable page={page} planned={planned} />
        <PlanCards page={page} planned={planned} />
        {page.leftNote !== null && (
          <p className="border-t border-border px-4 py-3 text-caption text-muted-foreground md:px-6">
            {page.leftNote}
          </p>
        )}
      </section>
      {canPlan && (
        <Button type="submit" className="h-11 w-full md:hidden" disabled={planned.saving}>
          {planned.saving ? "Saving..." : "Save Planned Amounts"}
        </Button>
      )}
    </form>
  );
}
