import type { SupabaseClient } from "@supabase/supabase-js";
import {
  readAccounts,
  readList,
  type CountriesRead,
} from "@/features/budget/loadScreens";
import { isStoredId } from "@/features/import/storedTransactions";
import type { Reporter } from "@/features/monitoring/reporter";
import { shownAccounts } from "@/features/settings/shownCountries";
import { PART_TRIP_ID_COLUMNS } from "@/features/splits/readParts";
import { readTrips } from "@/features/trips/tripStore";
import {
  LONG_READ,
  readAllRows,
  type CountOption,
  type RowQuery,
} from "@/lib/readAllRows";
import type { PaymentsToChoose } from "./choosePayments";
import { paymentsToChoose, type NamedPostedRow } from "./paymentsToChoose";
import { readReimbursementLinks } from "./readLinks";

const COLUMNS =
  "id, account_id, posted_on, amount_minor, currency, description, note, " +
  `base_amount_minor, base_currency, base_rate, type, hidden, trip_id, ${PART_TRIP_ID_COLUMNS}`;

type StoredRow = {
  id: string;
  account_id: string;
  posted_on: string;
  amount_minor: number;
  currency: string;
  description: string;
  note: string | null;
  base_amount_minor: number;
  base_currency: string;
  base_rate: string;
  type: string | null;
  hidden: boolean;
  trip_id: string | null;
  /** Only a split row has any. */
  parts: readonly { trip_id: string | null }[];
};

function toNamedRow(row: StoredRow): NamedPostedRow {
  return {
    id: row.id,
    accountId: row.account_id,
    postedOn: row.posted_on,
    description: row.description,
    note: row.note,
    type: row.type,
    hidden: row.hidden,
    tripId: row.trip_id,
    partTripIds: row.parts.flatMap(({ trip_id }) => trip_id ?? []),
    amount: { minor: row.amount_minor, currency: row.currency },
    base: { minor: row.base_amount_minor, currency: row.base_currency },
    baseRate: row.base_rate,
  };
}

/**
 * Every payment, of any month, so a search in the dialog asks for nothing more. Split
 * charges come with them, only to say that a trip has some, which can't be paid back.
 */
function readPayments(client: SupabaseClient): Promise<StoredRow[]> {
  return readAllRows(
    (options: CountOption) =>
      client
        .from("transactions")
        .select(COLUMNS, options)
        .in("type", ["spending", "split"])
        .eq("hidden", false) as unknown as RowQuery<StoredRow>,
    ["id"],
    { ...LONG_READ, operation: "read-payments" },
  );
}

/**
 * What Choose Payment opens with for this row, read all at once. Null if a read
 * fails, which is reported, or if there's no such money in.
 */
export async function loadPaymentsToChoose(
  client: SupabaseClient,
  id: string,
  countriesRead: CountriesRead,
  report: Reporter,
): Promise<PaymentsToChoose | null> {
  if (!isStoredId(id)) return null;
  try {
    const [countries, found, payments, links, accounts, trips] = await Promise.all([
      countriesRead,
      readList<StoredRow>(
        client.from("transactions").select(COLUMNS).eq("id", id),
        "read-row",
      ),
      readPayments(client),
      readReimbursementLinks(client),
      readAccounts(client),
      readTrips(client),
    ]);
    if (found.length === 0 || found[0].amount_minor <= 0) return null;

    return paymentsToChoose({
      reimbursement: toNamedRow(found[0]),
      candidates: payments.map(toNamedRow),
      links,
      accounts: shownAccounts(accounts, countries),
      trips,
    });
  } catch (error) {
    report(error);
    return null;
  }
}
