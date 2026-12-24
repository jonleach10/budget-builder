"use client";

import {
  createContext,
  startTransition,
  useContext,
  useOptimistic,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { choiceHref, type AccountChoice } from "./accountChoice";

type Choices = {
  /** The owner's latest choice, or the page's own once it has settled. */
  choice: AccountChoice;
  /** Shows a choice in the controls at once, and opens its page. */
  open: (next: AccountChoice, options?: { scroll: boolean }) => void;
};

const ChoicesContext = createContext<Choices | null>(null);

export function useAccountChoice(): Choices {
  const choices = useContext(ChoicesContext);
  if (choices === null) throw new Error("useAccountChoice needs AccountChoices.");
  return choices;
}

/**
 * One choice for the picker, From, To and the shortcuts, so a second choice made
 * before the first one's page arrives builds on the first, not on the page still
 * showing. The choice lasts as long as the navigation: once a page settles, by
 * that choice, a later one, Back or Forward, the controls show that page's own
 * account and period. The figures and Rename Account never read it, because they
 * belong to the page that's showing.
 */
export function AccountChoices({
  page,
  children,
}: {
  /** The account and period of the page that's showing. */
  page: AccountChoice;
  children: ReactNode;
}) {
  const router = useRouter();
  const [choice, show] = useOptimistic(page);

  const open: Choices["open"] = (next, options) => {
    // One transition holds both, so React drops the choice as the page settles.
    startTransition(() => {
      show(next);
      router.push(choiceHref(next), options);
    });
  };

  return <ChoicesContext value={{ choice, open }}>{children}</ChoicesContext>;
}
