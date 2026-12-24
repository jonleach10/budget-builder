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

export function allow(request: Request): void {
  run(`grant ${RIGHTS[request]} to authenticated`);
}
