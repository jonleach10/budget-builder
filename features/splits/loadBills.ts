import type { SupabaseClient } from "@supabase/supabase-js";
import {
  readAccounts,
  readList,
  type CountriesRead,
} from "@/features/budget/loadScreens";
import { merchantKey } from "@/features/categorize/pastCategories";
import { hasText, withoutRedacted } from "@/features/categorize/text";
import { addDays } from "@/features/fx/dates";
import { REDACTED } from "@/features/import/redact";
import { isStoredId } from "@/features/import/storedTransactions";
import type { Reporter } from "@/features/monitoring/reporter";
import { shownAccounts } from "@/features/settings/shownCountries";
import { readAllRows, type CountOption, type RowQuery } from "@/lib/readAllRows";
import type { ShopHistory, ShopRow } from "./pastBills";
import { PART_COLUMNS, partsOfRows, type StoredPart } from "./readParts";

/** 13 months, which holds the bill of a year ago with some days to spare. */
const DAYS_BACK = 396;

const COLUMNS =
  "id, account_id, posted_on, amount_minor, currency, description, note, ppd_id, " +
  `ordering_party_id, type, category_id, hidden, ${PART_COLUMNS}`;

type BillRow = {
  id: string;
  account_id: string;
  posted_on: string;
  amount_minor: number;
  currency: string;
  description: string;
  note: string | null;
  ppd_id: string | null;
  ordering_party_id: string | null;
  type: string | null;
  category_id: string | null;
  hidden: boolean;
  parts: readonly StoredPart[];
};

function keyOf({ ppd_id, ordering_party_id, description }: BillRow): string | undefined {
  return merchantKey({
    ppdId: ppd_id ?? undefined,
    orderingPartyId: ordering_party_id ?? undefined,
    description,
  });
}

/**
 * Finds at least the rows whose bank text gives the same merchant key. A removed
 * number, and letters that match in more than one way, can be anything.
 */
function likeText(description: string): string {
  const literal = (text: string) =>
    text.replace(/[\\%_]/g, "\\$&").replace(/ß|ẞ|ss/gi, "%");
  if (!description.includes(REDACTED)) return literal(description);
  return `%${withoutRedacted(description).split(" ").map(literal).join("%")}%`;
}

function toShopRow(row: BillRow): ShopRow {
  return {
    id: row.id,
    postedOn: row.posted_on,
    amount: { minor: row.amount_minor, currency: row.currency },
    type: row.type,
    category: row.category_id,
    hidden: row.hidden,
    name: row.note,
  };
}

/** The shop's rows in the bill's currency, the bill among them. A row with no shop has none. */
async function readShopRows(client: SupabaseClient, bill: BillRow): Promise<BillRow[]> {
  const key = keyOf(bill);
  if (key === undefined) return [];

  const rows = await readAllRows(
    (options: CountOption) => {
      const query = client
        .from("transactions")
        .select(COLUMNS, options)
        .eq("currency", bill.currency)
        .eq("hidden", false)
        .gte("posted_on", addDays(bill.posted_on, -DAYS_BACK));
      return (
        hasText(bill.ppd_id)
          ? query.eq("ppd_id", bill.ppd_id)
          : hasText(bill.ordering_party_id)
            ? query.eq("ordering_party_id", bill.ordering_party_id)
            : query.ilike("description", likeText(bill.description))
      ) as unknown as RowQuery<BillRow>;
    },
    ["id"],
    { operation: "read-shop-rows" },
  );
  return rows.filter((row) => keyOf(row) === key);
}

/**
 * The bills the Split form suggests parts from: the same shop's rows and their
 * parts, from 13 months before this one on. Later ones are there because a name
 * can have been sorted on one. Null if a read fails, which is reported, or if
 * there's no such row.
 */
export async function loadShopBills(
  client: SupabaseClient,
  id: string,
  countriesRead: CountriesRead,
  report: Reporter,
): Promise<ShopHistory | null> {
  if (!isStoredId(id)) return null;
  try {
    const [countries, accounts, [bill]] = await Promise.all([
      countriesRead,
      readAccounts(client),
      readList<BillRow>(client.from("transactions").select(COLUMNS).eq("id", id), "read-row"),
    ]);
    if (bill === undefined) return null;

    const shown = new Set(shownAccounts(accounts, countries).map((account) => account.id));
    const rows = (await readShopRows(client, bill)).filter((row) => shown.has(row.account_id));
    return {
      rows: rows.map(toShopRow),
      parts: partsOfRows(rows, (category) => category),
    };
  } catch (error) {
    report(error);
    return null;
  }
}
