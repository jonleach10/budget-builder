import { describe, expect, it } from "vitest";
import { passThroughHash } from "@/features/import/__fixtures__/load";
import { parseStatement } from "@/features/import/parseStatement";
import { MAX_UPLOAD_BYTES } from "@/features/import/uploadLimit";
import { callPaths, countCalls, parseAccessLine, parseAccessLog, parsePgStats, pgMetrics } from "./apiLog.ts";
import { parseArgs, stamp } from "./args.ts";
import { parseBuildRoutes } from "./buildOutput.ts";
import { IMPORT_FILE_NAME, importFileText } from "./importFile.ts";
import { benchRoutes, monthFrom } from "./routes.ts";
import { navigationTour } from "./tour.ts";

describe("parseArgs", () => {
  it("needs a label, and has defaults for the rest", () => {
    expect(() => parseArgs([])).toThrow(/--label/);
    const options = parseArgs(["--label", "baseline-main"]);
    expect(options).toMatchObject({ label: "baseline-main", scale: 1, runs: 7, latencyMs: 20, shotDir: null });
    expect(options.sections).not.toContain("shots");
    expect(options.sections).toContain("build");
  });

  it("still takes --latency 0 for no added delay", () => {
    expect(parseArgs(["--label", "x", "--latency", "0"]).latencyMs).toBe(0);
  });

  it("reads scale, runs, latency and sections", () => {
    const options = parseArgs([
      "--label", "x", "--scale", "10", "--runs", "3", "--latency", "40", "--skip", "build,import",
    ]);
    expect(options).toMatchObject({ scale: 10, runs: 3, interactionRuns: 3, latencyMs: 40 });
    expect(options.sections).toEqual(["pages", "nav", "interactions", "auth", "db"]);
  });

  it("checks tokens as hosted does unless told otherwise", () => {
    expect(parseArgs(["--label", "x"])).toMatchObject({ auth: "hs256", maxLoad: null, allowBusy: false });
    expect(parseArgs(["--label", "x", "--auth", "es256"]).auth).toBe("es256");
    expect(() => parseArgs(["--label", "x", "--auth", "rs256"])).toThrow(/--auth/);
    expect(() => parseArgs(["--label", "x", "--auth"])).toThrow(/--auth/);
  });

  it("reads the load limit and its override", () => {
    expect(parseArgs(["--label", "x", "--max-load", "8", "--allow-busy"])).toMatchObject({ maxLoad: 8, allowBusy: true });
    expect(() => parseArgs(["--label", "x", "--max-load", "0"])).toThrow(/--max-load/);
    expect(() => parseArgs(["--label", "x", "--max-load", "lots"])).toThrow(/--max-load/);
  });

  it("adds the shots section when given a folder", () => {
    const options = parseArgs(["--label", "x", "--only", "pages", "--shots", "/tmp/shots"]);
    expect(options.sections).toEqual(["pages", "shots"]);
    expect(options.shotDir).toBe("/tmp/shots");
  });

  it("refuses a bad value rather than guess", () => {
    expect(() => parseArgs(["--label", "x", "--scale", "0"])).toThrow(/--scale/);
    expect(() => parseArgs(["--label", "x", "--runs", "2.5"])).toThrow(/--runs/);
    expect(() => parseArgs(["--label", "x", "--only", "everything"])).toThrow(/--only/);
    expect(() => parseArgs(["--label", "../escape"])).toThrow(/--label/);
    expect(() => parseArgs(["--label", "x", "--fast"])).toThrow(/Unknown/);
  });
});

describe("stamp", () => {
  it("is the local date and time to the minute", () => {
    expect(stamp(new Date(2026, 11, 5, 9, 7))).toBe("20261205-0907");
  });
});

describe("navigationTour", () => {
  it("clicks from every stop to every other exactly once, each from where the last click led", () => {
    const stops = ["a", "b", "c", "d"];
    const tour = navigationTour(stops);

    expect(tour).toHaveLength(stops.length * (stops.length - 1));
    expect(new Set(tour.map(([from, to]) => `${from}>${to}`)).size).toBe(tour.length);
    expect(tour.every(([from, to]) => from !== to)).toBe(true);
    tour.slice(1).forEach(([from], index) => expect(from).toBe(tour[index][1]));
    expect(tour[0][0]).toBe("a");
  });

  it("has nothing to walk with one stop", () => {
    expect(navigationTour(["only"])).toEqual([]);
  });
});

describe("importFileText", () => {
  const accounts = [{ id: "card", lastFour: "2222", format: "chase-card" as const, currency: "USD" }];

  it.each([2_000, 10_000])("gives %i rows the real parser reads, all in USD and under the upload limit", async (count) => {
    const text = importFileText(count);
    const { transactions } = await parseStatement({ fileName: IMPORT_FILE_NAME, text, accounts, hash: passThroughHash });

    expect(transactions).toHaveLength(count);
    expect(new Set(transactions.map(({ amount }) => amount.currency))).toEqual(new Set(["USD"]));
    expect(Buffer.byteLength(text)).toBeLessThan(MAX_UPLOAD_BYTES);
  });

  it("dates every row years before any seeded month, with no two rows alike", () => {
    const lines = importFileText(10_000).split("\n").slice(1);
    expect(new Set(lines).size).toBe(lines.length);
    expect(lines.every((line) => /^\d\d\/\d\d\/201[5-8],/.test(line))).toBe(true);
  });
});

describe("the gateway's access log", () => {
  const server =
    '172.18.0.1 - - [15/Dec/2026:14:45:44 +0000] "GET /rest/v1/transactions?select=id&month=eq.x HTTP/1.1" 200 512 "-" "node"';
  const rpc = '172.18.0.1 - - [15/Dec/2026:14:45:44 +0000] "POST /rest/v1/rpc/import_transactions HTTP/1.1" 200 10 "-" "node"';
  const auth = '172.18.0.1 - - [15/Dec/2026:14:45:44 +0000] "GET /auth/v1/user HTTP/1.1" 200 900 "-" "node"';
  const browser =
    '172.18.0.1 - - [15/Dec/2026:14:45:44 +0000] "POST /auth/v1/token?grant_type=password HTTP/1.1" 200 900 "http://127.0.0.1:3100/" "Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15"';
  const health = '172.18.0.1 - - [15/Dec/2026:14:45:44 +0000] "HEAD /rest-admin/v1/ready HTTP/1.1" 200 0 "-" "Bun/1.4.2"';

  it("keeps the method and path, never the query string", () => {
    expect(parseAccessLine(server)).toEqual({ method: "GET", path: "/rest/v1/transactions", status: 200, from: "server" });
  });

  it("skips notices and the gateway's own health checks", () => {
    expect(parseAccessLog(["2026/12/15 [notice] start worker", health, server].join("\n"))).toHaveLength(1);
  });

  it("counts calls from the server by kind, and the browser's apart", () => {
    const calls = parseAccessLog([server, server, rpc, auth, browser].join("\n"));
    expect(countCalls(calls)).toEqual({
      serverRest: 2,
      serverRpc: 1,
      serverAuth: 1,
      serverOther: 0,
      serverTotal: 4,
      browserTotal: 1,
    });
    expect(callPaths(calls)["server GET /rest/v1/transactions"]).toBe(2);
  });
});

describe("pg_stat_statements rows", () => {
  it("sum by role, with the app's and the auth server's apart", () => {
    const byRole = parsePgStats("authenticated|12|3.5\nauthenticator|20|1.25\nsupabase_auth_admin|4|0.75\n");
    expect(pgMetrics(byRole)).toEqual({
      pgCalls: 36,
      pgMs: 5.5,
      pgCallsAuthenticated: 12,
      pgMsAuthenticated: 3.5,
      pgCallsAuthAdmin: 4,
      pgMsAuthAdmin: 0.75,
      pgCallsOther: 20,
    });
  });
});

describe("benchRoutes", () => {
  it("covers every screen, with the default query each needs", () => {
    const routes = benchRoutes({
      month: "2026-12",
      lastMonth: "2026-11",
      accounts: { "Sandbox Card": "card-id", "Sandbox Girokonto": "giro-id" },
    });
    const paths = routes.map(({ path }) => path);

    expect(paths).toContain("/budget?month=2026-12&view=combined");
    expect(paths).toContain("/accounts?account=giro-id");
    expect(paths).toContain("/recurring");
    expect(paths).toContain("/settings");
    expect(new Set(routes.map(({ name }) => name)).size).toBe(routes.length);
    expect(routes.filter((route) => route.signedOut).map(({ path }) => path)).toEqual(["/login"]);
  });

  it("refuses a seed with no card account", () => {
    expect(() => benchRoutes({ month: "2026-12", lastMonth: "2026-11", accounts: {} })).toThrow(/Sandbox Card/);
  });
});

describe("monthFrom", () => {
  it("steps back across a year in UTC", () => {
    expect(monthFrom(new Date("2027-01-15T12:00:00Z"), -1)).toBe("2026-12");
  });
});

describe("parseBuildRoutes", () => {
  it("reads routes with and without sizes", () => {
    const output = [
      "Route (app)",
      "┌ ƒ /",
      "├ ○ /_not-found",
      "├ ƒ /budget                 1.2 kB         130 kB",
      "└ ƒ /settings",
      "ƒ  (Dynamic)  server-rendered on demand",
    ].join("\n");
    expect(parseBuildRoutes(output)).toEqual([
      { route: "/", kind: "dynamic" },
      { route: "/_not-found", kind: "static" },
      { route: "/budget", kind: "dynamic", size: "1.2 kB", firstLoadJs: "130 kB" },
      { route: "/settings", kind: "dynamic" },
    ]);
  });
});
