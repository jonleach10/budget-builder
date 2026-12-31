"use client";

import { useState, type ReactNode } from "react";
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
      className="grid grid-cols-2 gap-1 rounded-[20px] bg-frost-wash p-1 shadow-hairline md:inline-flex md:flex-wrap md:gap-0.5 md:self-start md:p-[3px]">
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
 *
 * Once everything is reviewed, `empty` takes the place of what they show. The section
 * stays behind it, hidden, because a save that took the last row off the list can still
 * have failed in part, and its open dialog says so.
 */
export function ReviewSections({
  empty = null,
  section,
  counts,
  slots,
}: {
  /** What shows in place of the sections when nothing is left in any of them. */
  empty?: ReactNode;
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

  // A page that opens with nothing to review has no dialog to keep.
  const isEmpty = empty !== null;
  const [hadRows, setHadRows] = useState(!isEmpty);
  if (!isEmpty && !hadRows) setHadRows(true);

  return (
    <>
      {isEmpty ? (
        empty
      ) : (
        <SectionTabs section={shown} counts={counts} onChoose={chooseSection} />
      )}
      {/* Hidden, not taken out, and always in this place, so React keeps what's open. */}
      {hadRows && <div className={isEmpty ? "hidden" : "contents"}>{slots[shown]}</div>}
    </>
  );
}
