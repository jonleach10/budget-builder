import { canSelect } from "./rowSelection";
import type { TransactionLine } from "./transactionsScreenData";

/** Selects a row, to add it to a trip with others. 44px on a phone, so it's easy to hit. */
export function SelectRow({
  line,
  selected,
  onSelect,
}: {
  line: TransactionLine;
  selected: boolean;
  onSelect: (id: string, on: boolean) => void;
}) {
  const name = `Select ${line.title} from ${line.date}`;
  const usable = canSelect(line);
  return (
    <label className="inline-flex size-11 shrink-0 items-center justify-center md:size-8">
      <input
        type="checkbox"
        aria-label={
          usable ? name : `${name}. It's split, and each part has its own trip.`
        }
        checked={selected}
        disabled={!usable}
        onChange={(event) => onSelect(line.id, event.target.checked)}
        className="size-[18px] accent-primary outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
      />
    </label>
  );
}
