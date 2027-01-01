import { useRef, useState } from "react";
import type { TransactionLine } from "@/features/transactions/transactionsScreenData";
import { useSave } from "@/hooks/use-save";
import { messageForRead } from "@/lib/outOfStep";
import type { RowsForTrip } from "./bulkTrip";
import type { RowsForTripResult } from "./loadBulkTrip";

/** The dialog, open for the rows that were selected. `read` is null until it has loaded. */
export type OpenRowsForTrip = {
  lines: readonly TransactionLine[];
  read: RowsForTrip | null;
  error: string | null;
};

/**
 * Opens the dialog for the selected rows and reads what it needs, as Choose Payment
 * does. The list can be read while it loads, because it's the rows from the page.
 */
export function useRowsForTrip(
  loadRows: (ids: readonly string[]) => Promise<RowsForTripResult>,
) {
  const [open, setOpen] = useState<OpenRowsForTrip | null>(null);
  const { run } = useSave();
  // Which opening a reply is for, because the owner can close it and select other rows.
  const latest = useRef(0);

  return {
    open,
    openFor(lines: readonly TransactionLine[]) {
      latest.current += 1;
      const mine = latest.current;
      setOpen({ lines, read: null, error: null });
      run(
        () => loadRows(lines.map(({ id }) => id)),
        (result) => {
          if (latest.current !== mine) return;
          setOpen(
            result.ok
              ? { lines, read: result.read, error: null }
              : { lines, read: null, error: messageForRead(result.message) },
          );
        },
      );
    },
    close() {
      latest.current += 1;
      setOpen(null);
    },
  };
}
