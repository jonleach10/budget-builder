import type { SupabaseClient } from "@supabase/supabase-js";
import type { CategorySource } from "@/features/categorize/pastCategories";
import { readAllRows, type RowQuery } from "@/lib/readAllRows";
import type { Transaction } from "./types";

/**
 * A row whose category the owner confirmed, with only what past categories
 * learn from: the merchant's fields and the category. Every confirmed row of
 * every date is read, so leaving the other columns out keeps the read small.
 */
export type ConfirmedRow = Pick<
  Transaction,
  "description" | "ppdId" | "orderingPartyId"
> & {
  categoryId: string | null;
  categorySource: CategorySource | null;
};

type ConfirmedRowColumns = {
  id: string;
  description: string;
  ppd_id: string | null;
  ordering_party_id: string | null;
  category_id: string | null;
  category_source: string | null;
};

const CONFIRMED_COLUMNS =
  "id, description, ppd_id, ordering_party_id, category_id, category_source";

/** Throws `ReadRowsError` if any page fails, so there's never a partial result. */
export async function readConfirmedRows(
  client: SupabaseClient,
): Promise<ConfirmedRow[]> {
  const rows = await readAllRows(
    (options) =>
      client
        .from("transactions")
        .select(CONFIRMED_COLUMNS, options)
        .eq("category_source", "manual") as unknown as RowQuery<ConfirmedRowColumns>,
    ["id"],
    { operation: "read-confirmed-rows" },
    // No first wave (LONG_READ): an import's second page of these runs beside
    // its read of nearby rows, which comes second anyway, so a first wave would
    // add requests and save no round trip.
  );

  return rows.map((row) => ({
    description: row.description,
    ppdId: row.ppd_id ?? undefined,
    orderingPartyId: row.ordering_party_id ?? undefined,
    categoryId: row.category_id,
    categorySource: row.category_source as CategorySource | null,
  }));
}
