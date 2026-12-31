"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { paramsOf } from "@/features/transactions/transactionsParams";
import { useUrlChoice } from "@/hooks/use-url-choice";
import { chooseOnClick } from "@/lib/urlChoice";
import { cn } from "@/lib/utils";
import {
  readReviewSection,
  SECTIONS,
  sectionHref,
  type ReviewSection,
} from "./sections";

function SectionTabs({
  section,
  counts,
  onChoose,
}: {
  section: ReviewSection;
  counts: Record<ReviewSection, number>;
  onChoose: (section: ReviewSection) => void;
}) {
  return (
    <nav
      aria-label="Review sections"
      className="grid grid-cols-2 gap-1 rounded-[20px] bg-frost-wash p-1 shadow-hairline md:inline-flex md:gap-0.5 md:self-start md:rounded-full md:p-[3px]">
      {SECTIONS.map(({ value, label, phoneLabel }) => {
        const selected = value === section;
        return (
          <Link
            key={value}
            href={sectionHref(value)}
            scroll={false}
            // Shown in place, so there's no page to fetch ahead.
            prefetch={false}
            onClick={(event) => chooseOnClick(event, () => onChoose(value))}
            aria-current={selected ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 items-center justify-center rounded-full px-3.5 text-body-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-h-[30px]",
              selected ? "bg-accent text-white" : "text-moon-mist hover:text-white",
            )}>
            <span className="hidden md:inline">{label}</span>
            <span className="md:hidden">{phoneLabel}</span>
            <span
              className={cn(
                "ml-1.5 font-normal tabular-nums",
                selected ? "text-moon-mist" : "text-muted-foreground",
              )}>
              {counts[value].toLocaleString("en-US")}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

/**
 * One load builds every section, so a tab shows its section in place and pushes
 * its address, with no request. Back, a reload or a shared link shows the section
 * the address names.
 */
export function ReviewSections({
  section,
  counts,
  slots,
}: {
  /** The section the server read from the address. */
  section: ReviewSection;
  counts: Record<ReviewSection, number>;
  slots: Record<ReviewSection, ReactNode>;
}) {
  const search = useSearchParams();
  const read = (from: URLSearchParams) => readReviewSection(paramsOf(from));
  const [shown, chooseSection] = useUrlChoice(search === null ? section : read(search), {
    read,
    hrefOf: sectionHref,
  });

  return (
    <>
      <SectionTabs section={shown} counts={counts} onChoose={chooseSection} />
      {slots[shown]}
    </>
  );
}
