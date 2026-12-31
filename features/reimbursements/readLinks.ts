import type { SupabaseClient } from "@supabase/supabase-js";
import { readAllRows, type CountOption, type RowQuery } from "@/lib/readAllRows";
import type { ReimbursementLink } from "./countedAmounts";

/** Either row of a link, as the read joins it. */
type StoredLinkedRow = {
  type: string | null;
  hidden: boolean;
  amount_minor: number;
  currency: string;
  base_amount_minor: number;
  base_currency: string;
  base_rate: string;
};

type StoredLink = {
  reimbursement_id: string;
  payment_id: string;
  amount_minor: number;
  counted_minor: number;
  reimbursement: StoredLinkedRow;
  payment: StoredLinkedRow;
};

const LINKED_ROW_COLUMNS =
  "type, hidden, amount_minor, currency, base_amount_minor, base_currency, base_rate";

/** Both rows point at the same table, so each names the foreign key it goes by. */
const LINK_COLUMNS =
  "reimbursement_id, payment_id, amount_minor, counted_minor, " +
  `reimbursement:transactions!links_reimbursement_fkey(${LINKED_ROW_COLUMNS}), ` +
  `payment:transactions!links_payment_fkey(${LINKED_ROW_COLUMNS})`;

function toLinkedRow(row: StoredLinkedRow): ReimbursementLink["payment"] {
  return {
    type: row.type,
    hidden: row.hidden,
    amount: { minor: row.amount_minor, currency: row.currency },
    base: { minor: row.base_amount_minor, currency: row.base_currency },
    baseRate: row.base_rate,
  };
}

/**
 * Every link, whichever months and accounts a screen shows, because a payment
 * and the money back for it can be in different ones. Both rows come with each
 * link, so a screen can read this alongside its own rows.
 */
export async function readReimbursementLinks(
  client: SupabaseClient,
): Promise<ReimbursementLink[]> {
  const links = await readAllRows(
    (options: CountOption) =>
      client
        .from("reimbursement_links")
        .select(LINK_COLUMNS, options) as unknown as RowQuery<StoredLink>,
    ["reimbursement_id", "payment_id"],
    { operation: "read-reimbursement-links" },
  );
  return links.map((link) => ({
    reimbursementId: link.reimbursement_id,
    paymentId: link.payment_id,
    amountMinor: link.amount_minor,
    countedMinor: link.counted_minor,
    reimbursement: toLinkedRow(link.reimbursement),
    payment: toLinkedRow(link.payment),
  }));
}
