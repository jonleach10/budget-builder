import type { SupabaseClient } from "@supabase/supabase-js";
import { merchantKey } from "@/features/categorize/pastCategories";
import { readAllRows, type CountOption, type RowQuery } from "@/lib/readAllRows";

type Shopped = Parameters<typeof merchantKey>[0] & { type: string | null };

/** The shops with a row the owner split, by their merchant keys. */
export function splitShopsIn(rows: readonly Shopped[]): ReadonlySet<string> {
  return new Set(
    rows.filter(({ type }) => type === "split").flatMap((row) => merchantKey(row) ?? []),
  );
}

type SplitShopRow = {
  description: string;
  ppd_id: string | null;
  ordering_party_id: string | null;
};

/** The same, from every split row of every month. */
export async function readSplitShops(client: SupabaseClient): Promise<ReadonlySet<string>> {
  const rows = await readAllRows(
    (options: CountOption) =>
      client
        .from("transactions")
        .select("description, ppd_id, ordering_party_id", options)
        .eq("type", "split") as unknown as RowQuery<SplitShopRow>,
    ["id"],
    { operation: "read-split-shops" },
  );
  return splitShopsIn(
    rows.map(({ description, ppd_id, ordering_party_id }) => ({
      type: "split",
      description,
      ppdId: ppd_id ?? undefined,
      orderingPartyId: ordering_party_id ?? undefined,
    })),
  );
}
