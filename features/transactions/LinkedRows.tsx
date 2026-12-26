"use client";

import { IntentLink } from "@/components/intent-link";
import type { LinkedLine, RowLinks } from "./rowLinks";

function LinkedRow({ line, onLeave }: { line: LinkedLine; onLeave: () => void }) {
  return (
    <li className="flex items-start justify-between gap-3 py-2 first:pt-0">
      <div className="min-w-0 [overflow-wrap:anywhere]">
        <div className="text-foreground">{line.title}</div>
        {line.detail !== null && (
          <div className="text-caption text-muted-foreground">{line.detail}</div>
        )}
        {line.month !== null && (
          <IntentLink
            href={line.month.href}
            // Edit Row would open again on this row when its month does.
            onClick={onLeave}
            className="inline-flex min-h-11 items-center rounded-sm text-caption text-foreground underline underline-offset-2 outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-ring md:min-h-0">
            {line.month.text}
          </IntentLink>
        )}
      </div>
      <div className="shrink-0 text-right tabular-nums">
        <div className="text-foreground">{line.amount}</div>
        {line.part !== null && (
          <div className="text-caption text-muted-foreground">{`Part ${line.part}`}</div>
        )}
      </div>
    </li>
  );
}

/**
 * The rows this one goes with: what paid a payment back, or what a reimbursement
 * pays back. Nothing for a row with no link that counts.
 */
export function LinkedRows({
  links,
  onLeave,
}: {
  links: RowLinks | null;
  /** Called as the owner goes to another month. */
  onLeave: () => void;
}) {
  if (links === null) return null;
  const isPayment = links.kind === "payment";
  const lines = isPayment ? links.paidBack : links.paysBack;
  if (lines.length === 0) return null;

  const title = isPayment ? "Paid Back" : "Pays Back";
  return (
    <section
      aria-label={title}
      className="rounded-xl bg-frost-wash px-4 py-3 text-body-sm shadow-hairline">
      <h3 className="mb-2 text-caption font-medium text-muted-foreground">{title}</h3>
      <ul className="divide-y divide-border">
        {lines.map((line) => (
          <LinkedRow key={line.id} line={line} onLeave={onLeave} />
        ))}
      </ul>
      {isPayment ? (
        <div className="flex justify-between gap-3 border-t border-border pt-2 text-foreground">
          <span>Counted</span>
          <span className="tabular-nums">{links.counted}</span>
        </div>
      ) : (
        <p className="text-caption text-muted-foreground">
          {links.leftOver ?? "Nothing left over."}
        </p>
      )}
    </section>
  );
}
