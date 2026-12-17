/**
 * Reads the local API gateway's access log, which `docker logs` prints one
 * request a line, to count the calls a page makes to Supabase. A browser sends
 * a browser's user agent, and the Next server's fetch doesn't, so the agent
 * tells the two apart. Only the method and path are kept, never a query string.
 */

export type ApiCall = {
  method: string;
  path: string;
  status: number;
  from: "server" | "browser";
};

export type ApiCounts = {
  serverRest: number;
  serverRpc: number;
  serverAuth: number;
  serverOther: number;
  serverTotal: number;
  browserTotal: number;
};

const ACCESS_LINE =
  /^\S+ \S+ \S+ \[[^\]]+\] "([A-Z]+) (\S+) HTTP\/[\d.]+" (\d{3}) \S+ "[^"]*" "([^"]*)"/;

export function parseAccessLine(line: string): ApiCall | null {
  const match = ACCESS_LINE.exec(line);
  if (match === null) return null;
  const [, method, target, status, agent] = match;
  const path = target.split("?")[0];
  // The gateway's own health checks aren't the app's calls.
  if (path.startsWith("/rest-admin/") || path === "/health") return null;
  return {
    method,
    path,
    status: Number(status),
    from: /Mozilla\//.test(agent) ? "browser" : "server",
  };
}

export function parseAccessLog(text: string): ApiCall[] {
  return text
    .split("\n")
    .map(parseAccessLine)
    .filter((call): call is ApiCall => call !== null);
}

export function countCalls(calls: readonly ApiCall[]): ApiCounts {
  const server = calls.filter(({ from }) => from === "server");
  const rpc = server.filter(({ path }) => path.startsWith("/rest/v1/rpc/")).length;
  const rest = server.filter(({ path }) => path.startsWith("/rest/v1/")).length - rpc;
  const auth = server.filter(({ path }) => path.startsWith("/auth/v1/")).length;
  return {
    serverRest: rest,
    serverRpc: rpc,
    serverAuth: auth,
    serverOther: server.length - rest - rpc - auth,
    serverTotal: server.length,
    browserTotal: calls.length - server.length,
  };
}

/** Such as "GET /rest/v1/transactions": how many times each was called. */
export function callPaths(calls: readonly ApiCall[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const { method, path, from } of calls) {
    const key = `${from} ${method} ${path}`;
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

export type RoleStats = { calls: number; ms: number };

/**
 * pg_stat_statements rows as `psql -At` prints them: role|calls|total ms.
 * Maps the roles to the names the summary uses.
 */
export function parsePgStats(text: string): Record<string, RoleStats> {
  const byRole: Record<string, RoleStats> = {};
  for (const line of text.split("\n")) {
    const [role, calls, ms] = line.trim().split("|");
    if (role === undefined || calls === undefined || ms === undefined || role === "") continue;
    byRole[role] = { calls: Number(calls), ms: Number(ms) };
  }
  return byRole;
}

export function pgMetrics(byRole: Record<string, RoleStats>): Record<string, number> {
  const all = Object.values(byRole);
  const of = (role: string) => byRole[role] ?? { calls: 0, ms: 0 };
  const known = new Set(["authenticated", "supabase_auth_admin"]);
  const other = Object.entries(byRole)
    .filter(([role]) => !known.has(role))
    .map(([, stats]) => stats);
  return {
    pgCalls: all.reduce((sum, { calls }) => sum + calls, 0),
    pgMs: all.reduce((sum, { ms }) => sum + ms, 0),
    pgCallsAuthenticated: of("authenticated").calls,
    pgMsAuthenticated: of("authenticated").ms,
    pgCallsAuthAdmin: of("supabase_auth_admin").calls,
    pgMsAuthAdmin: of("supabase_auth_admin").ms,
    pgCallsOther: other.reduce((sum, { calls }) => sum + calls, 0),
  };
}
