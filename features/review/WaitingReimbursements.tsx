"use client";

import { useState } from "react";
import { OutlineButton } from "@/components/ui/action-buttons";
import { Notice, useNotice } from "@/components/ui/notice";
import { AmountWithOriginal } from "@/features/budget/ScreenParts";
import { ChoosePaymentDialog } from "@/features/reimbursements/ChoosePayment";
import type { HandedBack } from "@/features/reimbursements/choosePayments";
import { usePaymentsToChoose } from "@/features/reimbursements/usePaymentsToChoose";
import { EditRowDialog } from "@/features/transactions/EditRow";
import { useRowEditActions } from "@/features/transactions/rowEditActions";
import type { TransactionLine } from "@/features/transactions/transactionsScreenData";
import { useSave } from "@/hooks/use-save";
import { cn } from "@/lib/utils";
import { openLine } from "./optimisticInbox";
import { rowSavedNotice } from "./reviewForm";
import type { ReviewInbox, WaitingReimbursements as Waiting } from "./reviewInbox";

type RowActions = {
  onChange: (line: TransactionLine) => void;
  onChoose: (line: TransactionLine) => void;
};

function Actions({ line, onChange, onChoose }: RowActions & { line: TransactionLine }) {
  const name = `${line.title} from ${line.date}`;
  return (
    <span className="flex shrink-0 justify-end gap-2">
      <OutlineButton
        aria-label={`Change ${name}`}
        className="md:h-8 md:px-3"
        onClick={() => onChange(line)}>
        Change
      </OutlineButton>
      <OutlineButton
        aria-label={`Choose Payment for ${name}`}
        className="md:h-8 md:px-3"
        onClick={() => onChoose(line)}>
        Choose Payment...
      </OutlineButton>
    </span>
  );
}

function Title({ line }: { line: TransactionLine }) {
  return (
    <div className="min-w-0 [overflow-wrap:anywhere]">
      <div className="font-eyebrow text-foreground">{line.title}</div>
      {line.bankText !== null && (
        <div className="text-caption text-muted-foreground">{line.bankText}</div>
      )}
    </div>
  );
}

const TOTAL = "Counted as income meanwhile";
const HEAD = "py-2 px-2 text-left font-medium";

function WaitingTable({ waiting: { rows, total }, ...actions }: RowActions & { waiting: Waiting }) {
  return (
    <div className="hidden overflow-x-auto md:block">
      <table className="w-full min-w-[720px] table-fixed text-body-sm">
        <caption className="sr-only">
          Reimbursements waiting for a payment, newest first
        </caption>
        <thead className="text-caption text-muted-foreground">
          <tr className="border-b border-border">
            {/* Wide enough for a date from another year, which shows its year. */}
            <th scope="col" className={cn(HEAD, "w-[124px] pl-6")}>Date</th>
            <th scope="col" className={HEAD}>Description</th>
            <th scope="col" className={cn(HEAD, "w-32")}>Account</th>
            <th scope="col" className={cn(HEAD, "w-28 text-right")}>Amount</th>
            <th scope="col" className={cn(HEAD, "w-[268px] pr-6 text-right")}>
              Actions
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((line) => (
            <tr key={line.id} className="border-b border-border align-top">
              <td className="py-2.5 pr-2 pl-6 whitespace-nowrap text-muted-foreground">
                {line.date}
              </td>
              <td className="px-2 py-2.5">
                <Title line={line} />
              </td>
              <td className="px-2 py-2.5 text-moon-mist [overflow-wrap:anywhere]">
                {line.account}
              </td>
              <td className="px-2 py-2.5 text-right">
                <AmountWithOriginal line={line} />
              </td>
              <td className="py-1.5 pr-6 pl-2">
                <Actions line={line} {...actions} />
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot className="font-medium text-ice-highlight">
          <tr>
            <th scope="row" colSpan={3} className="py-2.5 pr-2 pl-6 text-left font-medium">
              {TOTAL}
            </th>
            <td className="px-2 py-2.5 text-right tabular-nums">{total}</td>
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function WaitingList({ waiting: { rows, total }, ...actions }: RowActions & { waiting: Waiting }) {
  return (
    <div className="px-4 text-body-sm md:hidden">
      <ul aria-label="Reimbursements waiting for a payment" className="divide-y divide-border">
        {rows.map((line) => (
          <li key={line.id} className="flex flex-col gap-2 py-3">
            <div className="flex items-start justify-between gap-3">
              <Title line={line} />
              <div className="shrink-0 text-right">
                <AmountWithOriginal line={line} />
              </div>
            </div>
            <div className="text-caption text-muted-foreground [overflow-wrap:anywhere]">
              {`${line.date} · ${line.account}`}
            </div>
            <Actions line={line} {...actions} />
          </li>
        ))}
      </ul>
      <div className="flex justify-between gap-3 border-t border-border py-3 font-medium text-ice-highlight">
        <span>{TOTAL}</span>
        <span className="tabular-nums">{total}</span>
      </div>
    </div>
  );
}

/**
 * Reimbursements with no payment yet. All of each counts as income meanwhile, so
 * none of them needs review: the owner can leave one here for as long as they like.
 */
export function WaitingReimbursements({
  waiting,
  categories,
}: {
  waiting: Waiting;
  categories: ReviewInbox["categories"];
}) {
  const { message, show, region } = useNotice();
  const [changing, setChanging] = useState<TransactionLine | null>(null);
  // Kept whole, so the notice can name a row that has left the list by then.
  const [choosingLine, setChoosingLine] = useState<TransactionLine | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const choosing = usePaymentsToChoose();
  const { saveReimbursement } = useRowEditActions();
  const { saving, run } = useSave();
  const actions: RowActions = {
    onChange: setChanging,
    onChoose: (line) => {
      setChoosingLine(line);
      setSaveError(null);
      choosing.openFor(line.id);
    },
  };

  function save(line: TransactionLine, { links }: HandedBack) {
    setSaveError(null);
    run(
      () => saveReimbursement(line.id, { links }),
      (result) => {
        if (result.ok) {
          choosing.close();
          show(rowSavedNotice(line));
          return;
        }
        setSaveError(result.message);
        // Another tab may have used a payment, so what's left of each is read again.
        choosing.refresh(line.id);
      },
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-body-sm text-muted-foreground">
        These count as income until you choose a payment.
      </p>
      <Notice message={message} region={region} />
      <section
        aria-label="Reimbursements"
        className="overflow-hidden rounded-2xl bg-card shadow-glass">
        {waiting.rows.length === 0 ? (
          <p className="px-6 py-12 text-center text-body-sm text-moon-mist">
            No reimbursements are waiting for a payment. Any that are waiting show here
            and count as income.
          </p>
        ) : (
          <>
            <WaitingTable waiting={waiting} {...actions} />
            <WaitingList waiting={waiting} {...actions} />
          </>
        )}
      </section>
      <EditRowDialog
        line={openLine(waiting.rows, changing)}
        categories={categories}
        onClose={() => setChanging(null)}
        onSaved={(line) => show(rowSavedNotice(line))}
      />
      <ChoosePaymentDialog
        open={choosing.open}
        submitText="Save Payments"
        saving={saving}
        saveError={saveError}
        onClose={choosing.close}
        onChoose={(payments) => choosingLine !== null && save(choosingLine, payments)}
      />
    </div>
  );
}
