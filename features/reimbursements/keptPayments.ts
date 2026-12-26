import type { AccountRow } from "@/features/budget/rows";
import { handBack, type HandedBack } from "./choosePayments";
import { paymentsToChoose } from "./paymentsToChoose";
import type { NamedLink } from "./readLinks";

/**
 * The payments a row is still linked to while its links hold nothing: it has
 * another type now, or it's hidden. Edit Row fills them in, where they still fit,
 * so making the row a reimbursement again doesn't drop them unseen.
 */
export function keptPaymentsFrom(
  links: readonly NamedLink[],
  shownAccounts: readonly AccountRow[],
) {
  const linked = new Set(links.map(({ reimbursementId }) => reimbursementId));

  return (row: {
    id: string;
    type: string | null;
    hidden: boolean;
  }): HandedBack | undefined => {
    const counts = row.type === "reimbursement" && !row.hidden;
    if (counts || !linked.has(row.id)) return undefined;

    const kept = links.filter(({ reimbursementId }) => reimbursementId === row.id);
    const data = paymentsToChoose({
      reimbursement: { id: row.id, ...kept[0].reimbursement },
      candidates: kept.map(({ paymentId, payment }) => ({ id: paymentId, ...payment })),
      links,
      accounts: shownAccounts,
    });
    const payments = handBack(data, data.start);
    return payments === null || payments.links.length === 0 ? undefined : payments;
  };
}
