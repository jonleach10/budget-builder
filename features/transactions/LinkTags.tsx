import { Clock, Link as ChainLink } from "lucide-react";
import type { RowLinks } from "./rowLinks";

/** Says the row goes with another one. */
export function LinkTag({ text }: { text: string }) {
  return (
    <span className="inline-flex items-center gap-1 text-caption text-muted-foreground">
      <ChainLink className="size-3" strokeWidth={1.5} aria-hidden="true" />
      {text}
    </span>
  );
}

/** Nothing for a reimbursement that waits for its payment: it pays nothing back yet. */
export function ReimbursementTag({ links }: { links: RowLinks | null }) {
  if (links === null) return null;
  if (links.kind === "payment") return <LinkTag text="Paid back" />;
  return links.paysBack.length > 0 ? <LinkTag text="Pays back" /> : null;
}

/** What a reimbursement says under its title. */
export function LinkNotes({ links }: { links: RowLinks | null }) {
  if (links?.kind !== "reimbursement") return null;

  const waiting = links.paysBack.length === 0;
  return links.notes.map((note) => (
    <div
      key={note}
      className="flex items-center gap-1.5 text-caption text-muted-foreground">
      {waiting && (
        <Clock className="size-3 shrink-0" strokeWidth={1.5} aria-hidden="true" />
      )}
      {note}
    </div>
  ));
}
