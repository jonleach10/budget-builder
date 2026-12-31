"use client";

import { createContext, useContext, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { paramsOf } from "@/features/transactions/transactionsParams";
import { useUrlChoice } from "@/hooks/use-url-choice";
import { readView, screenHref, type BudgetView } from "./screenParams";

/** Shows another view in place. Missing outside `ViewSlots`, where the switcher's links navigate. */
const ChooseView = createContext<((view: BudgetView) => void) | null>(null);

export function useChooseView(): ((view: BudgetView) => void) | null {
  return useContext(ChooseView);
}

/**
 * Every view of the screen arrives in one load, so the switcher shows another in
 * place and pushes its address, with no request. Back, a reload or a shared link
 * shows the view the address names.
 */
export function ViewSlots({
  path,
  month,
  view,
  views,
  slots,
}: {
  path: string;
  /** Null on a screen that covers no one month. */
  month: string | null;
  /** The view the server read from the address. */
  view: BudgetView;
  views: readonly BudgetView[];
  slots: Partial<Record<BudgetView, ReactNode>>;
}) {
  const search = useSearchParams();
  const read = (from: URLSearchParams) => readView(paramsOf(from), views);
  const [shown, chooseView] = useUrlChoice(search === null ? view : read(search), {
    read,
    hrefOf: (next) => screenHref(path, { month, view: next }),
  });

  return (
    <ChooseView value={chooseView}>{slots[shown] ?? slots[view]}</ChooseView>
  );
}
