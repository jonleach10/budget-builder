import { useId, useState, type ReactNode } from "react";
import { ChevronRight, CircleAlert } from "lucide-react";
import { AmountWithOriginal } from "@/features/budget/ScreenParts";
import { cn } from "@/lib/utils";
import type { RowSplit, TransactionLine } from "./transactionsScreenData";

export function partsText({ parts }: RowSplit): string {
  return `${parts.length} Parts`;
}

/** Under the row's title, open or closed, when its parts are stored wrong. */
export function SplitProblem({ split }: Pick<TransactionLine, "split">) {
  if (!split?.doesntAddUp) return null;
  return (
    <div className="flex items-start gap-1.5 text-caption text-ember-glow">
      <CircleAlert className="mt-px size-3.5 shrink-0" aria-hidden="true" />
      The parts don&apos;t add up to this row.
    </div>
  );
}

function PartList({
  id,
  title,
  split: { parts, found },
}: {
  id: string;
  title: string;
  split: RowSplit;
}) {
  return (
    <ul
      id={id}
      aria-label={`Parts of ${title}`}
      className="divide-y divide-border rounded-xl bg-frost-wash px-3 py-1 md:rounded-none md:bg-transparent md:p-0">
      {parts.map((part) => (
        // On a laptop, the category and amount line up with the table's own columns.
        <li
          key={part.id}
          className={cn(
            "grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 py-2 md:grid-cols-[minmax(0,1fr)_144px_128px] md:gap-x-0",
            found !== undefined && !found.includes(part.id) && "opacity-60",
          )}>
          <div className="[overflow-wrap:anywhere] md:pr-4">
            {part.name ?? <span className="text-muted-foreground">No Label</span>}
            {found?.includes(part.id) && (
              // The others are dimmed, which a screen reader can't tell.
              <span className="sr-only">, matches the filters</span>
            )}
          </div>
          <div className="row-start-2 text-caption text-moon-mist [overflow-wrap:anywhere] md:col-start-2 md:row-start-1 md:pr-4 md:text-body-sm">
            {part.detail}
          </div>
          <div className="col-start-2 row-span-2 row-start-1 text-right md:col-start-3 md:row-span-1">
            <AmountWithOriginal line={part} />
          </div>
        </li>
      ))}
    </ul>
  );
}

type RowParts = {
  /** Shows and hides the parts. Null on a row that isn't split. */
  toggle: ReactNode;
  /** The parts while they're open. */
  list: ReactNode;
};

/**
 * What a split row adds to its line. It starts open when a filter or the search
 * found one of its parts, and the owner can open or close it after that.
 */
export function useRowParts({ title, split }: TransactionLine): RowParts {
  const id = useId();
  const [chosen, setChosen] = useState<boolean | null>(null);
  if (split === undefined) return { toggle: null, list: null };

  const open = chosen ?? split.found !== undefined;
  const text = `${open ? "Hide" : "Show"} ${partsText(split)}`;
  return {
    toggle: (
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={`${text} of ${title}`}
        onClick={() => setChosen(!open)}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-md text-caption text-moon-mist outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-ring md:min-h-6">
        <ChevronRight
          className={cn(
            "size-4 shrink-0 transition-transform motion-reduce:transition-none",
            open && "rotate-90",
          )}
          strokeWidth={1.5}
          aria-hidden="true"
        />
        {text}
      </button>
    ),
    list: open ? <PartList id={id} title={title} split={split} /> : null,
  };
}

/** Changes with what a filter found, so a row opens again for the next one. */
export function rowKey({ id, split }: TransactionLine): string {
  return split?.found === undefined ? id : [id, ...split.found].join(":");
}
