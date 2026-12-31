"use client";

import type { MouseEvent } from "react";
import { IntentLink } from "@/components/intent-link";
import { OutlineButton } from "@/components/ui/action-buttons";
import { leftOverText } from "@/features/reimbursements/linkTexts";
import { cn } from "@/lib/utils";
import type { LinkedLine, RowLinks } from "./rowLinks";

type Leaving = {
  /** While its form saves, a link does nothing, so the reply finds the form. */
  saving: boolean;
  /** Called as the owner goes to another month. */
  onLeave: () => void;
};

function MonthLink({
  month,
  saving,
  onLeave,
}: Leaving & { month: NonNullable<LinkedLine["month"]> }) {
  function handleClick(event: MouseEvent) {
    if (saving) event.preventDefault();
    // Edit Row would open again on this row when its month does.
    else onLeave();
  }

  return (
    <IntentLink
      href={month.href}
      onClick={handleClick}
      aria-disabled={saving || undefined}
      className={cn(
        "inline-flex min-h-11 items-center rounded-sm text-caption text-foreground underline underline-offset-2 outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-ring md:min-h-0",
        saving && "cursor-not-allowed opacity-50",
      )}>
      {month.text}
    </IntentLink>
  );
}

function LinkedRow({ line, ...leaving }: Leaving & { line: LinkedLine }) {
  return (
    <li className="flex items-start justify-between gap-3 py-2 first:pt-0">
      <div className="min-w-0 [overflow-wrap:anywhere]">
        <div className="text-foreground">{line.title}</div>
        {line.detail !== null && (
          <div className="text-caption text-muted-foreground">{line.detail}</div>
        )}
        {line.month !== null && <MonthLink month={line.month} {...leaving} />}
      </div>
      <div className="shrink-0 text-right tabular-nums">
        <div className="text-foreground">{line.amount}</div>
        {line.original !== null && (
          <div className="text-caption text-muted-foreground">{line.original}</div>
        )}
        <div className="text-caption text-muted-foreground">{line.part}</div>
      </div>
    </li>
  );
}

/** What the owner can do about a reimbursement's payments, and where that stands. */
type Choosing = {
  onChoose: () => void;
  /** The payments shown are chosen here, and Save Row stores them. */
  unsaved: boolean;
  /** The row will be hidden, so it's in no total and doesn't count as income. */
  hidden: boolean;
  /** Says which stored links Save Row removes, or null. */
  dropped: string | null;
};

const NONE_CHOSEN = "No payment chosen yet.";
const COUNTS_AS_INCOME = "This row counts as income until you choose one.";

function ReimbursementFoot({
  links: { paysBack, leftOver },
  choosing: { onChoose, unsaved, hidden, dropped },
}: {
  links: Extract<RowLinks, { kind: "reimbursement" }>;
  choosing: Choosing;
}) {
  const none = paysBack.length === 0;
  const left = leftOver === null ? "Nothing left over" : leftOverText(leftOver, hidden);
  const text = none ? NONE_CHOSEN : `${left}.`;
  return (
    <div className="flex flex-col items-start gap-2 text-caption text-muted-foreground">
      <p>
        {text}
        {none && !hidden && ` ${COUNTS_AS_INCOME}`}
        {unsaved && " Not saved yet."}
      </p>
      {dropped !== null && <p className="text-moon-mist">{dropped}</p>}
      <OutlineButton className="md:h-8 md:px-3" onClick={onChoose}>
        {none ? "Choose Payment..." : "Change Payment..."}
      </OutlineButton>
    </div>
  );
}

/**
 * The rows this one goes with: what paid a payment back, or what a reimbursement
 * pays back. Nothing for a row that's neither.
 */
export function LinkedRows({
  links,
  choosing,
  ...leaving
}: Leaving & { links: RowLinks | null; choosing: Choosing }) {
  if (links === null) return null;
  const isPayment = links.kind === "payment";
  const lines = isPayment ? links.paidBack : links.paysBack;

  const title = isPayment ? "Paid Back" : "Pays Back";
  return (
    <section
      aria-label={title}
      className="rounded-xl bg-frost-wash px-4 py-3 text-body-sm shadow-hairline">
      <h3 className="mb-2 text-caption font-medium text-muted-foreground">{title}</h3>
      {lines.length > 0 && (
        <ul className="divide-y divide-border">
          {lines.map((line, index) => (
            // A row on a hidden account has no ID here, and no row keeps any state.
            <LinkedRow key={index} line={line} {...leaving} />
          ))}
        </ul>
      )}
      {isPayment ? (
        <div className="flex justify-between gap-3 border-t border-border pt-2 text-foreground">
          <span>Counted</span>
          <span className="tabular-nums">{links.counted}</span>
        </div>
      ) : (
        <ReimbursementFoot links={links} choosing={choosing} />
      )}
    </section>
  );
}
