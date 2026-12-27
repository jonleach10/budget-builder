import { useEffect, useState, type Dispatch } from "react";
import type { ShopHistory } from "./pastBills";
import type { SplitFormAction } from "./splitForm";
import type { BillsState } from "./splitTexts";

/** Long enough for a slow connection. The form can be used meanwhile. */
const BILLS_LIMIT_MS = 15_000;

/** Null when they can't be read, or when an expired session sends the request to log in. */
export async function fetchShopBills(
  rowId: string,
  signal: AbortSignal,
): Promise<ShopHistory | null> {
  try {
    const reply = await fetch(`/transactions/bills?row=${encodeURIComponent(rowId)}`, {
      signal,
      redirect: "error",
    });
    return reply.ok ? ((await reply.json()) as ShopHistory) : null;
  } catch {
    return null;
  }
}

/**
 * Reads the shop's earlier bills once, as the form opens, and gives them to it.
 * Nothing waits for them: a slow or failed read leaves a form to fill in by hand.
 */
export function useShopBills(rowId: string, change: Dispatch<SplitFormAction>): BillsState {
  const [state, setState] = useState<BillsState>("loading");

  useEffect(() => {
    const request = new AbortController();
    const limit = setTimeout(() => request.abort(), BILLS_LIMIT_MS);
    let closed = false;

    void fetchShopBills(rowId, request.signal).then((history) => {
      clearTimeout(limit);
      if (closed) return;
      if (history !== null) change({ do: "learn", history });
      setState(history === null ? "failed" : "ready");
    });

    return () => {
      closed = true;
      clearTimeout(limit);
      request.abort();
    };
  }, [rowId, change]);

  return state;
}
