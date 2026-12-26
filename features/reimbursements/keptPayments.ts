import type { AccountRow } from "@/features/budget/rows";
import { handBack, type HandedBack } from "./choosePayments";
import { paymentsToChoose } from "./paymentsToChoose";
import type { NamedLink } from "./readLinks";

export type KeptPayments = {
  /**
   * The payments a row is still linked to while its links hold nothing: it has
   * another type now, or it's hidden. Edit Row fills them in, so making the row a
   * reimbursement again doesn't drop them unseen.
   */
  keptPayments?: HandedBack;
  /** How many payments it's linked to that can't take the money any more. */
  unfitPayments?: number;
};

/** What Edit Row has to know about stored links that a save would replace. */
export function keptPaymentsFrom(
  links: readonly NamedLink[],
  shownAccounts: readonly AccountRow[],
) {
  const linked = new Set(links.map(({ reimbursementId }) => reimbursementId));

  return (row: { id: string; type: string | null; hidden: boolean }): KeptPayments => {
    if (!linked.has(row.id)) return {};

    const kept = links.filter(({ reimbursementId }) => reimbursementId === row.id);
    const data = paymentsToChoose({
      reimbursement: { id: row.id, ...kept[0].reimbursement },
      candidates: kept.map(({ paymentId, payment }) => ({ id: paymentId, ...payment })),
      links,
      accounts: shownAccounts,
    });
    const payments = handBack(data, data.start);
    const fitting = payments?.links.length ?? 0;
    const counts = row.type === "reimbursement" && !row.hidden;
    return {
      ...(counts || payments === null || fitting === 0 ? {} : { keptPayments: payments }),
      ...(fitting === kept.length ? {} : { unfitPayments: kept.length - fitting }),
    };
  };
}
