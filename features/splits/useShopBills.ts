import { useEffect, useState, type Dispatch } from "react";
import type { SplitReads } from "./partTrips";
import type { SplitFormAction } from "./splitForm";
import type { BillsState } from "./splitTexts";

/** Long enough for a slow connection. The form can be used meanwhile. */
const BILLS_LIMIT_MS = 15_000;

/**
 * Null when they can't be read, when no answer has come within 15 seconds, or when
 * an expired session sends the request to log in. `closed` stops it.
 */
export async function fetchShopBills(
  rowId: string,
  closed: AbortSignal,
): Promise<SplitReads | null> {
  const request = new AbortController();
  const stop = () => request.abort();
  const limit = setTimeout(stop, BILLS_LIMIT_MS);
  closed.addEventListener("abort", stop);
  try {
    const reply = await fetch(`/transactions/bills?row=${encodeURIComponent(rowId)}`, {
      signal: request.signal,
      redirect: "error",
    });
    return reply.ok ? ((await reply.json()) as SplitReads) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(limit);
    closed.removeEventListener("abort", stop);
  }
}

/**
 * Reads the shop's earlier bills and the trips once, as the form opens, and gives them
 * to it. Nothing waits for them: a slow or failed read leaves a form to fill in by
 * hand. A new split's form, and any after a failed read, says what happens to trips.
 */
export function useShopBills(rowId: string, change: Dispatch<SplitFormAction>): BillsState {
  const [state, setState] = useState<BillsState>("loading");

  useEffect(() => {
    const form = new AbortController();

    void fetchShopBills(rowId, form.signal).then((history) => {
      if (form.signal.aborted) return;
      if (history !== null) change({ do: "learn", history, trips: history.trips });
      setState(history === null ? "failed" : "ready");
    });

    return () => form.abort();
  }, [rowId, change]);

  return state;
}
