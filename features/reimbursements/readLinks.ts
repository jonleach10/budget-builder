import type { SupabaseClient } from "@supabase/supabase-js";
import { readAllRows, type CountOption, type RowQuery } from "@/lib/readAllRows";
import type { ReimbursementLink } from "./countedAmounts";

/** Either row of a link, as the read joins it. */
type StoredLinkedRow = {
  type: string | null;
  hidden: boolean;
  posted_on: string;
  amount_minor: number;
  currency: string;
  base_amount_minor: number;
  base_currency: string;
  base_rate: string;
};

type StoredNamedRow = StoredLinkedRow & {
  account_id: string;
  description: string;
  note: string | null;
};

type StoredLink<Row> = {
  reimbursement_id: string;
  payment_id: string;
  amount_minor: number;
  counted_minor: number;
  reimbursement: Row;
  payment: Row;
};

type LinkedRow = ReimbursementLink["payment"] & { postedOn: string };

/** A link with the day each row posted, and none of their text. */
export type DatedLink = ReimbursementLink & {
  reimbursement: LinkedRow;
  payment: LinkedRow;
};

/** What a screen says about a link's other row, beside what its figures need. */
type NamedRow = LinkedRow & {
  accountId: string;
  description: string;
  note: string | null;
};

/** A link with enough of both rows for either one to name the other. */
export type NamedLink = ReimbursementLink & {
  reimbursement: NamedRow;
  payment: NamedRow;
};

const LINKED_ROW_COLUMNS =
  "type, hidden, posted_on, amount_minor, currency, " +
  "base_amount_minor, base_currency, base_rate";

const NAMED_ROW_COLUMNS = `${LINKED_ROW_COLUMNS}, account_id, description, note`;

function toLinkedRow(row: StoredLinkedRow): LinkedRow {
  return {
    type: row.type,
    hidden: row.hidden,
    postedOn: row.posted_on,
    amount: { minor: row.amount_minor, currency: row.currency },
    base: { minor: row.base_amount_minor, currency: row.base_currency },
    baseRate: row.base_rate,
  };
}

function toNamedRow(row: StoredNamedRow): NamedRow {
  return {
    ...toLinkedRow(row),
    accountId: row.account_id,
    description: row.description,
    note: row.note,
  };
}

/** Both rows point at the same table, so each names the foreign key it goes by. */
async function readLinks<Stored, Row>(
  client: SupabaseClient,
  rowColumns: string,
  toRow: (stored: Stored) => Row,
) {
  const columns =
    "reimbursement_id, payment_id, amount_minor, counted_minor, " +
    `reimbursement:transactions!links_reimbursement_fkey(${rowColumns}), ` +
    `payment:transactions!links_payment_fkey(${rowColumns})`;
  const links = await readAllRows(
    (options: CountOption) =>
      client
        .from("reimbursement_links")
        .select(columns, options) as unknown as RowQuery<StoredLink<Stored>>,
    ["reimbursement_id", "payment_id"],
    { operation: "read-reimbursement-links" },
  );
  return links.map((link) => ({
    reimbursementId: link.reimbursement_id,
    paymentId: link.payment_id,
    amountMinor: link.amount_minor,
    countedMinor: link.counted_minor,
    reimbursement: toRow(link.reimbursement),
    payment: toRow(link.payment),
  }));
}

/**
 * Every link, whichever months and accounts a screen shows, because a payment
 * and the money back for it can be in different ones. Both rows come with each
 * link, so a screen can read this alongside its own rows.
 */
export function readReimbursementLinks(client: SupabaseClient): Promise<DatedLink[]> {
  return readLinks(client, LINKED_ROW_COLUMNS, toLinkedRow);
}

/** The same links, for a screen that says which row paid back which. */
export function readNamedLinks(client: SupabaseClient): Promise<NamedLink[]> {
  return readLinks(client, NAMED_ROW_COLUMNS, toNamedRow);
}
