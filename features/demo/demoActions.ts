import type { BudgetActions } from "@/features/budget/BudgetScreen";
import { copyMonth, saveBudget } from "@/features/budget/budgetChanges";
import { budgetStore } from "@/features/budget/budgetStore";
import type { Reporter } from "@/features/monitoring/reporter";
import { loadPaymentsToChoose } from "@/features/reimbursements/loadPayments";
import { reimbursementStore } from "@/features/reimbursements/reimbursementStore";
import { saveReimbursement } from "@/features/reimbursements/saveReimbursement";
import { loadShopBills } from "@/features/splits/loadBills";
import { removeSplit, saveSplit } from "@/features/splits/saveSplit";
import { splitStore } from "@/features/splits/splitStore";
import type { RowEditActions } from "@/features/transactions/rowEditActions";
import { editRow } from "@/features/transactions/rowEdits";
import { rowEditStore } from "@/features/transactions/rowEditStore";
import type { AddToTripActions } from "@/features/trips/AddToTrip";
import { bulkTripStore } from "@/features/trips/bulkTripStore";
import { loadRowsForTrip } from "@/features/trips/loadBulkTrip";
import { loadRowTrips } from "@/features/trips/loadRowTrips";
import { addRowsToTrip } from "@/features/trips/saveBulkTrip";
import type { FormReader } from "@/hooks/use-form-reader";
import type { RunningDemo } from "./DemoShell";

/**
 * What the app's pages hand its screens, for the demo: the same changes, by the same
 * code, on the demo's tables. Each page of the app has its server actions for this.
 */

/** Shown to whoever looks, because nothing leaves the demo. */
const report: Reporter = (failure) => console.error(failure);

const COUNTRIES = "us-and-germany";

type Parts = Pick<RunningDemo, "client" | "changed">;

/** Runs a change, then waits until what's on screen has been read again, as the app's reply brings its page along. */
const change =
  <Args extends unknown[], Result>(
    { changed }: Parts,
    run: (...args: Args) => Promise<Result>,
  ) =>
  async (...args: Args): Promise<Result> => {
    const result = await run(...args);
    await changed();
    return result;
  };

export function budgetActions(demo: Parts): BudgetActions {
  const store = budgetStore(demo.client, report);
  return {
    saveBudget: change(demo, (month, country, amounts) =>
      saveBudget(store, { month, country, amounts }),
    ),
    copyMonth: change(demo, (from, month, country) => copyMonth(store, { from, month, country })),
  };
}

export function rowActions(demo: Parts): RowEditActions {
  const { client } = demo;
  const rows = rowEditStore(client, report);
  const splits = splitStore(client, report);
  return {
    editRow: change(demo, (id, edit, shown) => editRow(rows, id, edit, shown)),
    async loadPayments(id) {
      const payments = await loadPaymentsToChoose(client, id, COUNTRIES, report);
      return payments === null
        ? { ok: false, message: "The payments can't be loaded. Close this, then try again." }
        : { ok: true, payments };
    },
    saveReimbursement: change(demo, (id, save) =>
      saveReimbursement({ rows, reimbursements: reimbursementStore(client, report) }, id, save),
    ),
    saveSplit: change(demo, (id, save) => saveSplit(splits, id, save)),
    removeSplit: change(demo, (id, shown) => removeSplit(splits, id, shown)),
  };
}

export function tripActions(demo: Parts): AddToTripActions {
  return {
    loadRowsForTrip: (ids) => loadRowsForTrip(demo.client, ids, COUNTRIES, report),
    addRowsToTrip: change(demo, (rows, trip) =>
      addRowsToTrip(bulkTripStore(demo.client, report), rows, trip),
    ),
  };
}

/** Answers the two addresses that a row's dialogs read as they open. */
export function formReader({ client }: Parts): FormReader {
  return async <Reply>(address: string): Promise<Reply | null> => {
    const { pathname, searchParams } = new URL(address, "https://demo.invalid");
    const id = searchParams.get("row") ?? "";
    const reads: Readonly<Record<string, () => Promise<unknown>>> = {
      "/transactions/trips": () => loadRowTrips(client, id, report),
      "/transactions/bills": () => loadShopBills(client, id, COUNTRIES, report),
    };
    const answer = await reads[pathname]?.();
    return answer === undefined || answer === "missing" ? null : (answer as Reply | null);
  };
}
