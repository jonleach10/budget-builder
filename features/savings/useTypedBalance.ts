import { useState } from "react";
import type { BalanceErrors } from "./balanceInput";

/** What's in the two fields, as typed. */
export type TypedBalance = { date: string; amount: string };

/** The two fields and what's wrong with each. A field that changes loses its error, which was about the old value. */
export function useTypedBalance(initial: () => TypedBalance) {
  const [typed, setTyped] = useState(initial);
  const [errors, setErrors] = useState<BalanceErrors>({});

  function change(field: keyof TypedBalance, value: string) {
    setTyped((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  return { typed, errors, setErrors, change };
}
