import { useEffect, useState } from "react";
import { useFormReader } from "@/hooks/use-form-reader";
import type { RowTrips, RowTripsRead } from "./rowTrip";

/**
 * Reads the trips and the row's own once, as Edit Row opens. Nothing waits for them,
 * so the rest of the row can be saved meanwhile. A split row has no trip to choose, so
 * nothing is read for one.
 */
export function useRowTrips(rowId: string, isSplit: boolean): RowTripsRead {
  const [read, setRead] = useState<RowTripsRead>("loading");
  const readForForm = useFormReader();

  useEffect(() => {
    if (isSplit) return;
    const form = new AbortController();
    const address = `/transactions/trips?row=${encodeURIComponent(rowId)}`;

    void readForForm<RowTrips>(address, form.signal).then((trips) => {
      if (!form.signal.aborted) setRead(trips ?? "failed");
    });

    return () => form.abort();
  }, [rowId, isSplit, readForForm]);

  return read;
}
