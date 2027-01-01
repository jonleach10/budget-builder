import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { onThisPage } from "@/lib/urlChoice";
import { clearFilters, NO_FILTERS, type TransactionFilters } from "./filterTransactions";
import { paramsOf, readTransactionFilters, transactionsHref } from "./transactionsParams";
import type { TransactionsScreenData } from "./transactionsScreenData";

/**
 * The filters over a month's rows. The account, type and category live in the URL,
 * so a reload or a link keeps them, and the month links carry them over. The rest
 * stay on the screen, which isn't keyed by month, so they carry over too.
 *
 * The screen holds them, because useSearchParams can lag a replaceState (it does
 * in development), and takes them from the URL again only when the URL changes
 * another way: a link, Back or a reload.
 */
export function useTransactionFilters(month: string, screen: TransactionsScreenData) {
  const fromUrl = readTransactionFilters(paramsOf(useSearchParams()), screen);
  const urlKey = transactionsHref(month, fromUrl);
  const [held, setHeld] = useState({
    urlKey,
    filters: { ...NO_FILTERS, ...fromUrl },
  });
  const filters: TransactionFilters =
    held.urlKey === urlKey ? held.filters : { ...held.filters, ...fromUrl };
  if (held.urlKey !== urlKey) setHeld({ urlKey, filters });

  return {
    filters,
    setFilters(next: TransactionFilters) {
      setHeld((current) => ({ ...current, filters: next }));
      const href = transactionsHref(month, next);
      // Replaced, not pushed, so Back leaves Transactions rather than undoing a filter.
      if (href !== transactionsHref(month, filters)) {
        window.history.replaceState(null, "", onThisPage(href, window.location.pathname));
      }
    },
    /** For a page that opens for one row, so no filter may leave it out. */
    clearHeld() {
      setHeld((current) => ({ ...current, filters: clearFilters(current.filters) }));
    },
  };
}
