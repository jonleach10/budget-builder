import { useEffect, useState, type Dispatch } from "react";
import { useFormReader, type FormReader } from "@/hooks/use-form-reader";
import { readForForm } from "@/lib/readForForm";
import type { SplitReads } from "./partTrips";
import type { SplitFormAction } from "./splitForm";
import type { BillsState } from "./splitTexts";

/** Null when they can't be read. `closed` stops it. */
export function fetchShopBills(
  rowId: string,
  closed: AbortSignal,
  read: FormReader = readForForm,
): Promise<SplitReads | null> {
  return read(`/transactions/bills?row=${encodeURIComponent(rowId)}`, closed);
}

/**
 * Reads the shop's earlier bills and the trips once, as the form opens, and gives them
 * to it. Nothing waits for them: a slow or failed read leaves a form to fill in by
 * hand. A new split's form, and any after a failed read, says what happens to trips.
 */
export function useShopBills(rowId: string, change: Dispatch<SplitFormAction>): BillsState {
  const [state, setState] = useState<BillsState>("loading");
  const read = useFormReader();

  useEffect(() => {
    const form = new AbortController();

    void fetchShopBills(rowId, form.signal, read).then((history) => {
      if (form.signal.aborted) return;
      if (history !== null) change({ do: "learn", history, trips: history.trips });
      setState(history === null ? "failed" : "ready");
    });

    return () => form.abort();
  }, [rowId, change, read]);

  return state;
}
