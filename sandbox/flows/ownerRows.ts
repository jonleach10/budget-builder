import { execFileSync } from "node:child_process";
import { OWNER } from "../users.ts";

/**
 * Puts the fake owner's rows straight into the sandbox's own database, on this
 * machine, for what no screen can make yet. A flow that adds rows takes them out.
 */

const DB_CONTAINER = "supabase_db_budget-builder-sandbox";

/** The fake owner's user ID, inside a statement. */
export const USER = `(select id from auth.users where email = '${OWNER.email}')`;

export function sql(text: string): string {
  return execFileSync(
    "docker",
    ["exec", DB_CONTAINER, "psql", "-U", "supabase_admin", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-qAt", "-c", text],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  ).trim();
}

/** One of the owner's accounts, inside a statement. */
export const accountId = (lastFour: string) =>
  `(select id from public.accounts where user_id = ${USER} and last_four = '${lastFour}')`;

type OwnerRow = {
  id: string;
  lastFour: string;
  postedOn: string;
  minor: number;
  description: string;
  /** Spending rows only, by name. The row has no type without one. */
  category?: string;
  /** A euro row's rate, and its USD amount at it. */
  euro?: { rate: string; baseMinor: number };
};

export function addRows(rows: readonly OwnerRow[]): void {
  const values = rows.map(({ id, lastFour, postedOn, minor, description, category, euro }) => {
    const type = category === undefined ? "null" : "'spending'";
    const categoryId =
      category === undefined
        ? "null"
        : `(select id from public.categories where user_id = ${USER} and name = '${category}')`;
    return `('${id}', ${USER}, ${accountId(lastFour)}, 'flow-${id}', '${postedOn}', ${minor},
      '${euro ? "EUR" : "USD"}', '${description}', ${euro?.baseMinor ?? minor}, 'USD', '${euro?.rate ?? "1"}',
      ${type}, ${categoryId})`;
  });
  sql(`
    insert into public.transactions (id, user_id, account_id, fingerprint, posted_on, amount_minor,
      currency, description, base_amount_minor, base_currency, base_rate, type, category_id)
    values ${values.join(", ")};`);
}

export function takeRowsOut(ids: readonly string[]): void {
  sql(`delete from public.transactions where id in (${ids.map((id) => `'${id}'`).join(", ")})`);
}

/** Runs a statement as the app's own request does, as the signed-in owner. */
function asOwner(statement: string): void {
  sql(`
    begin;
    select set_config('request.jwt.claims',
      json_build_object('sub', ${USER}, 'role', 'authenticated', 'aal', 'aal2')::text, true);
    set local role authenticated;
    ${statement};
    commit;`);
}

type Part = { payment: string; amount: number; counted?: number };

/** Saves a reimbursement's payments as the app will. */
export function choosePayments(reimbursement: string, parts: readonly Part[]): void {
  const links = parts.map(({ payment, amount, counted = amount }) => ({
    payment_id: payment,
    amount_minor: amount,
    counted_minor: counted,
  }));
  asOwner(`select public.set_reimbursement('${reimbursement}', '${JSON.stringify(links)}')`);
}

/** A part with no category is Personal. */
type SplitPart = readonly [name: string | null, minor: number, category: string | null];

/** Splits a row as the app will. An empty list takes the split away. */
export function splitRow(row: string, parts: readonly SplitPart[]): void {
  const stored = parts.map(([note, amount_minor, category]) => ({
    note,
    amount_minor,
    type: category === null ? "personal" : "spending",
    category_id:
      category === null
        ? null
        : sql(`select id from public.categories where user_id = ${USER} and name = '${category}'`),
  }));
  asOwner(`select public.set_split('${row}', '${JSON.stringify(stored)}')`);
}

/**
 * Such as "2025-10", this many months before this one. By this machine's own
 * calendar, as the seed dates its rows, so both mean the same month at any hour.
 */
export function monthsAgo(count: number): string {
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth() - count, 1)).toISOString().slice(0, 7);
}
