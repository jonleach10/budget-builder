"use client";

import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { IntentLink } from "@/components/intent-link";
import { Button } from "@/components/ui/button";
import { chooseOnClick } from "@/lib/urlChoice";
import { cn } from "@/lib/utils";
import { addMonths, monthName } from "./months";
import {
  screenHref,
  VIEW_LABELS,
  type BudgetView,
  type ScreenParams,
  type ViewParams,
} from "./screenParams";
import { useChooseView } from "./ViewSlots";

function MonthLink({
  href,
  label,
  icon: Icon,
}: {
  href: string;
  label: string;
  icon: typeof ChevronLeft;
}) {
  return (
    <Button
      asChild
      variant="ghost"
      size="icon"
      className="size-11 text-moon-mist md:size-8">
      <IntentLink href={href} aria-label={label} scroll={false}>
        <Icon strokeWidth={1.5} aria-hidden={true} />
      </IntentLink>
    </Button>
  );
}

/**
 * The month lives in the URL, so these are links, not state. Another month needs
 * its own data, so each arrow fetches its month ahead once the pointer or focus
 * comes to it.
 */
export function MonthControl({
  month,
  hrefFor,
}: {
  month: string;
  hrefFor: (month: string) => string;
}) {
  return (
    <div className="flex items-center justify-between gap-1 md:inline-flex">
      <MonthLink
        href={hrefFor(addMonths(month, -1))}
        label="Previous month"
        icon={ChevronLeft}
      />
      <span className="min-w-28 text-center text-body-sm font-medium text-foreground">
        {monthName(month)}
      </span>
      <MonthLink
        href={hrefFor(addMonths(month, 1))}
        label="Next month"
        icon={ChevronRight}
      />
    </div>
  );
}

/**
 * The month and view live in the URL. With one view, as with US Only, there's
 * nothing to switch to, so only the month shows.
 */
export function ScreenControls({
  path,
  params,
  views,
}: {
  path: string;
  params: ScreenParams;
  views: readonly BudgetView[];
}) {
  const { month, view } = params;

  return (
    <div className="flex w-full flex-col gap-3 md:w-auto md:flex-row md:flex-wrap md:items-center">
      <MonthControl
        month={month}
        hrefFor={(target) => screenHref(path, { month: target, view })}
      />

      {views.length > 1 && <ViewSwitcher path={path} params={params} views={views} />}
    </div>
  );
}

/**
 * Each view is a link to its address. Inside `ViewSlots`, which holds every view
 * of the screen, a plain click shows the view in place, with no request.
 */
export function ViewSwitcher({
  path,
  params,
  views,
}: {
  path: string;
  params: ViewParams;
  views: readonly BudgetView[];
}) {
  const { month, view } = params;
  const chooseView = useChooseView();

  return (
    <nav
      aria-label="Budget view"
      className="flex gap-0.5 rounded-full bg-frost-wash p-[3px] shadow-hairline md:inline-flex">
      {views.map((option) => {
        const selected = option === view;
        return (
          <Link
            key={option}
            href={screenHref(path, { month, view: option })}
            scroll={false}
            // Shown in place, so there's no page to fetch ahead.
            prefetch={chooseView === null ? null : false}
            onClick={(event) => {
              if (chooseView !== null) {
                chooseOnClick(event, () => chooseView(option));
              }
            }}
            aria-current={selected ? "page" : undefined}
            className={cn(
              "inline-flex min-h-10 flex-1 items-center justify-center rounded-full px-3.5 text-body-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-h-[30px] md:flex-none",
              selected
                ? "bg-accent text-white"
                : "text-moon-mist hover:text-white",
            )}>
            {VIEW_LABELS[option]}
          </Link>
        );
      })}
    </nav>
  );
}
