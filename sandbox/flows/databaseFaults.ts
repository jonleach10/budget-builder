import { execFileSync } from "node:child_process";

/**
 * Makes one of the app's database requests fail, by taking away the signed-in
 * role's right to it in the sandbox's own database, on this machine. A snapshot
 * puts rows back, not rights, so a flow that refuses one always allows it again.
 */

const DB_CONTAINER = "supabase_db_budget-builder-sandbox";

/** The right each request needs, as the migrations grant it. */
const RIGHTS = {
  "import function": "execute on function public.import_transactions(jsonb, jsonb, jsonb)",
  "adding a category": "insert on public.categories",
  "reading the rules": "select on public.rules",
  "reading the settings": "select on public.settings",
  "reading the trips": "select on public.trips",
} as const;

export type Request = keyof typeof RIGHTS;

function run(sql: string): void {
  execFileSync(
    "docker",
    ["exec", DB_CONTAINER, "psql", "-U", "supabase_admin", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-q", "-c", sql],
    { stdio: ["ignore", "pipe", "pipe"] },
  );
}

export function refuse(request: Request): void {
  run(`revoke ${RIGHTS[request]} from authenticated`);
}

/** Gives every right back, whichever were taken. Harmless when none was. */
export function allowAll(): void {
  run(Object.values(RIGHTS).map((right) => `grant ${right} to authenticated`).join("; "));
}
