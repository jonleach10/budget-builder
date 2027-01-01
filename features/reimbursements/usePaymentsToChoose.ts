import { useRef, useState } from "react";
import { useRowEditActions } from "@/features/transactions/rowEditActions";
import { useSave } from "@/hooks/use-save";
import { messageForRead } from "@/lib/outOfStep";
import type { PaymentsToChoose } from "./choosePayments";

/** Choose Payment, open for one row. `payments` is null until they've loaded. */
export type OpenPayments = {
  id: string;
  payments: PaymentsToChoose | null;
  error: string | null;
};

/**
 * Opens Choose Payment for a row and reads its payments. It asks the server as a
 * save does, because a page sends those one at a time: a read with no answer holds
 * up every save after it, and the page has to be reloaded.
 */
export function usePaymentsToChoose() {
  const [open, setOpen] = useState<OpenPayments | null>(null);
  const { run } = useSave();
  const { loadPayments } = useRowEditActions();
  // Which opening a reply is for, because the owner can close it or open another row.
  const latest = useRef(0);

  function read(id: string) {
    const mine = latest.current;
    run(
      () => loadPayments(id),
      (result) => {
        if (latest.current !== mine) return;
        setOpen((current) =>
          result.ok
            ? { id, payments: result.payments, error: null }
            : // After a refused save, what's on screen stays when the new read fails.
              {
                id,
                payments: current?.payments ?? null,
                error: messageForRead(result.message),
              },
        );
      },
    );
  }

  return {
    open,
    openFor(id: string) {
      latest.current += 1;
      setOpen({ id, payments: null, error: null });
      read(id);
    },
    /** Reads the payments again, after a save was refused because one had changed. */
    refresh(id: string) {
      read(id);
    },
    close() {
      latest.current += 1;
      setOpen(null);
    },
  };
}
