import type { SupabaseClient } from "@supabase/supabase-js";
import { addMonths } from "@/features/budget/months";
import { type BankRow, chaseBankFile } from "../features/demo/statements.ts";
import type { SandboxFile } from "./generate.ts";

/**
 * Made-up dinners a friend paid part of, for the screens that show both sides.
 * They're in two months before the 12 that Overview's trend and Rules' share
 * cover, on the two accounts whose All Months no flow counts, so every other
 * flow's figures stay as they were.
 */

/** The dinners' month and the one after it, as YYYY-MM. */
export function reimbursementMonths(today: string): { paid: string; after: string } {
  const month = today.slice(0, 7);
  return { paid: addMonths(month, -14), after: addMonths(month, -13) };
}

type Dinner = { name: string; month: "paid" | "after"; day: string; minor: number };
type MoneyBack = Dinner & { pays: { dinner: string; minor: number } | null };

const DINNERS: readonly Dinner[] = [
  { name: "SAMPLE HARBOR GRILL", month: "paid", day: "04", minor: -20_000 },
  { name: "SAMPLE BISTRO", month: "paid", day: "06", minor: -1_850 },
  { name: "SAMPLE TRATTORIA", month: "paid", day: "10", minor: -20_000 },
  { name: "SAMPLE PIZZA", month: "after", day: "01", minor: -6_000 },
];

const MONEY_BACK: readonly MoneyBack[] = [
  // In the same month as its dinner, and in the month after.
  { name: "SAMPLE FRIEND A", month: "paid", day: "12", minor: 10_000, pays: { dinner: "SAMPLE TRATTORIA", minor: 10_000 } },
  { name: "SAMPLE FRIEND B", month: "after", day: "02", minor: 10_000, pays: { dinner: "SAMPLE HARBOR GRILL", minor: 10_000 } },
  // More than its dinner, so $20.00 is left over.
  { name: "SAMPLE FRIEND C", month: "after", day: "04", minor: 8_000, pays: { dinner: "SAMPLE PIZZA", minor: 6_000 } },
  // Waits for its payment.
  { name: "SAMPLE FRIEND D", month: "after", day: "09", minor: 4_500, pays: null },
];

/** The dinners on Checking and the money back on Savings, as the bank exports them. */
export function reimbursementStatements(today: string): SandboxFile[] {
  const months = reimbursementMonths(today);
  const bankRows = (rows: readonly Dinner[], type: string): BankRow[] =>
    rows.map(({ name, month, day, minor }) => ({
      date: `${months[month]}-${day}`,
      description: name,
      minor,
      type,
    }));
  return [
    { name: "Chase1111_Activity_dinners.csv", text: chaseBankFile(bankRows(DINNERS, "MISC_DEBIT")) },
    { name: "Chase4444_Activity_dinners.csv", text: chaseBankFile(bankRows(MONEY_BACK, "MISC_CREDIT")) },
  ];
}

function check({ error }: { error: unknown }): void {
  if (error) throw error instanceof Error ? error : new Error(JSON.stringify(error));
}

/**
 * Decides the imported rows as the owner would: each dinner is Dining, and each
 * friend's row is a reimbursement, saved by the function the app will use.
 */
export async function decideReimbursements(
  client: SupabaseClient,
  diningId: string | undefined,
): Promise<void> {
  const names = [...DINNERS, ...MONEY_BACK].map(({ name }) => name);
  const found = await client.from("transactions").select("id, description").in("description", names);
  check(found);
  const ids = new Map(
    (found.data ?? []).map(({ id, description }) => [description as string, id as string]),
  );
  const idOf = (name: string): string => {
    const id = ids.get(name);
    if (id === undefined) throw new Error(`No row called ${name} to decide.`);
    return id;
  };

  check(
    await client
      .from("transactions")
      .update({ type: "spending", category_id: diningId, category_source: "manual" })
      .in("id", DINNERS.map(({ name }) => idOf(name)))
      .select("id"),
  );
  for (const { name, pays } of MONEY_BACK) {
    const links =
      pays === null
        ? []
        : [{ payment_id: idOf(pays.dinner), amount_minor: pays.minor, counted_minor: pays.minor }];
    check(
      await client.rpc("set_reimbursement", {
        p_reimbursement_id: idOf(name),
        p_links: links,
      }),
    );
  }
}
