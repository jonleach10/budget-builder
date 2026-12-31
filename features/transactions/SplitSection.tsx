import { OutlineButton } from "@/components/ui/action-buttons";
import { splitsFromRow, splittingOf } from "./rowSplitting";
import type { TransactionLine } from "./transactionsScreenData";

const PAID_BACK =
  "A reimbursement is linked to this payment, so it can't be split. To split it, choose another payment for that reimbursement first.";
const SAVE_FIRST = "Save or undo your other changes first.";
const WHAT_IT_DOES = "Divide this row into parts, each with its own label and category.";

function hintFor(isPaidBack: boolean, isUnsaved: boolean, isSplit: boolean): string | null {
  if (isPaidBack) return PAID_BACK;
  if (isUnsaved) return SAVE_FIRST;
  return isSplit ? null : WHAT_IT_DOES;
}

/** Edit Row's way to a split, on every row that can have one. */
export function SplitSection({
  line,
  unsaved,
  hintId,
  onSplit,
}: {
  line: TransactionLine;
  /** Edit Row holds changes, which would be lost, because it closes with the split. */
  unsaved: boolean;
  hintId: string;
  onSplit: () => void;
}) {
  const splitting = splittingOf(line);
  if (splitting === null) return null;

  const hint = hintFor(splitting === "paid-back", unsaved, splitting === "edit");
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      {splitting !== "paid-back" && (
        <OutlineButton
          className="md:h-8 md:px-3"
          aria-describedby={hint === null ? undefined : hintId}
          disabled={unsaved}
          onClick={onSplit}>
          {splitting === "edit" ? "Edit Split..." : "Split..."}
        </OutlineButton>
      )}
      {hint !== null && (
        <p id={hintId} className="min-w-0 flex-[1_1_240px] text-caption text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}

/** On the row itself, once its shop was split before, so a monthly bill saves a click. */
export function SplitButton({
  line,
  onSplit,
}: {
  line: TransactionLine;
  onSplit: () => void;
}) {
  if (!splitsFromRow(line)) return null;
  const isSplit = splittingOf(line) === "edit";
  return (
    <OutlineButton
      aria-label={isSplit ? `Edit Split of ${line.title}` : `Split ${line.title} from ${line.date}`}
      className="md:h-8 md:px-3"
      onClick={onSplit}>
      {isSplit ? "Edit Split..." : "Split..."}
    </OutlineButton>
  );
}
