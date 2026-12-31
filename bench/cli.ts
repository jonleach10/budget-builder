import { execFileSync, spawn, spawnSync, type ChildProcess } from "node:child_process";
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { cpus, loadavg, release, totalmem } from "node:os";
import { join } from "node:path";
import { assertLocalSupabase, assertLoopbackPorts, assertNoEnvLocal } from "../sandbox/guard.ts";
import { isProductionServer, listenerPidsFrom } from "../sandbox/mode.ts";
import { readStatus } from "../sandbox/status.ts";
import { parseArgs, stamp, type BenchOptions } from "./args.ts";
import { parseBuildRoutes } from "./buildOutput.ts";
import { accountIds, pgStatStatementsAvailable, rowCounts, snapshotRows } from "./db.ts";
import { proxyUrl } from "./latencyProxy.ts";
import { loadVerdict } from "./load.ts";
import type { BenchResult, Sample } from "./result.ts";
import { monthFrom } from "./routes.ts";
import { renderSummary } from "./summary.ts";

/**
 * npm run bench -- --label <name> [--scale <n>] [--latency <ms>] [...]
 *
 * Builds the app, times the dev loop, seeds the sandbox at a scale, serves the
 * build in production mode on the sandbox's port, and runs bench.spec.ts in
 * WebKit against it. See bench/README.md. Runs from a worktree with no
 * .env.local, against the local stack only, with the sandbox's own guard.
 */

const SUPABASE = ["supabase@2.122.0", "--workdir", "sandbox"];
const HOST = "127.0.0.1";
const PORT = "3100";
const PROXY_PORT = 54330;
const NEXT = "node_modules/next/dist/bin/next";
const RAW_FILE = "bench/.raw.jsonl";
const SERVER_LOG = "bench/.server.log";
const PROXY_LOG = "bench/.proxy.log";
const SANDBOX_VM = "colima: 2 CPUs, 4 GB (sandbox/cli.ts)";

function outputOf(command: string, args: readonly string[]): string {
  return execFileSync(command, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

function status() {
  return readStatus(outputOf("npx", [...SUPABASE, "status", "-o", "env"]));
}

function listeners(port: string | number): number[] {
  const text = spawnSync("lsof", ["-nP", "-t", `-iTCP@${HOST}:${port}`, "-sTCP:LISTEN"], { encoding: "utf8" }).stdout;
  return listenerPidsFrom(text ?? "");
}

function portBusy(port: string | number): boolean {
  return spawnSync("lsof", ["-nP", `-iTCP:${port}`, "-sTCP:LISTEN"], { stdio: "ignore" }).status === 0;
}

/** A server sandbox:prod (or a bench run) started, found the way sandbox/cli.ts finds it. */
function productionRunning(): boolean {
  return listeners(PORT).some((pid) => {
    const line = spawnSync("ps", ["-p", String(pid), "-o", "pid=,pgid=,command="], { encoding: "utf8" }).stdout;
    return isProductionServer((line ?? "").trim());
  });
}

type Timed = { ms: number; ok: boolean; output: string };

/** Runs a command to the end and times its wall clock, keeping its output. */
function timed(command: string, args: readonly string[], env: Record<string, string> = {}): Timed {
  const start = performance.now();
  const result = spawnSync(command, args, {
    encoding: "utf8",
    env: { ...process.env, ...env },
    maxBuffer: 256 * 1024 * 1024,
  });
  const ms = performance.now() - start;
  const output = `${result.stdout ?? ""}${result.stderr ?? ""}`;
  return { ms, ok: result.status === 0, output };
}

function say(text: string): void {
  console.log(`[bench] ${text}`);
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForServer(url: string, limitMs = 120_000): Promise<void> {
  const started = Date.now();
  while (Date.now() - started < limitMs) {
    try {
      // A path no route has, so no screen is loaded before the first-hit pass.
      await fetch(`${url}/bench-server-ready-probe`, { redirect: "manual" });
      return;
    } catch {
      await wait(250);
    }
  }
  throw new Error(`Nothing answered on ${url} within ${limitMs} ms.`);
}

function startDetached(command: string, args: readonly string[], env: Record<string, string>, logFile: string): ChildProcess {
  const log = openSync(logFile, "w");
  const child = spawn(command, args, {
    // Its own process group, as sandbox:prod does, so a stop reaches all of it
    // and sandbox:down can find and stop it too.
    detached: true,
    stdio: ["ignore", log, log],
    env: { ...process.env, ...env },
  });
  closeSync(log);
  return child;
}

function stopGroup(child: ChildProcess | null): void {
  if (child?.pid === undefined) return;
  try {
    process.kill(-child.pid, "SIGTERM");
  } catch {
    // It has already ended.
  }
}

function gitInfo(): BenchResult["git"] {
  return {
    sha: outputOf("git", ["rev-parse", "HEAD"]).trim(),
    branch: outputOf("git", ["rev-parse", "--abbrev-ref", "HEAD"]).trim(),
    dirty: outputOf("git", ["status", "--porcelain", "--untracked-files=no"]).trim() !== "",
  };
}

/** The 1-, 5- and 15-minute load averages, such as "3.88 3.71 3.73". */
function loadText(): string {
  return loadavg().map((value) => value.toFixed(2)).join(" ");
}

function machine(loads: Record<string, string>): BenchResult["machine"] {
  const [cpu] = cpus();
  return {
    os: `macOS (Darwin ${release()})`,
    cpu: cpu?.model ?? "unknown",
    cores: cpus().length,
    memoryGb: Math.round(totalmem() / 1024 ** 3),
    ...loads,
    loadAverageAtEnd: loadText(),
    node: process.version,
    playwright: outputOf("npx", ["playwright", "--version"]).trim(),
    browser: "WebKit (Playwright's Desktop Safari device), headless",
    supabaseVm: SANDBOX_VM,
  };
}

function buildSamples(options: BenchOptions, appEnv: Record<string, string>): { samples: Sample[]; buildOutput: string } {
  const samples: Sample[] = [];
  const sample = (name: string, result: Timed) => {
    say(`${name}: ${(result.ms / 1000).toFixed(1)} s${result.ok ? "" : " (failed)"}`);
    samples.push({
      section: "build",
      name,
      run: 1,
      metrics: { wallMs: result.ms },
      ...(result.ok ? {} : { error: result.output.split("\n").slice(-5).join(" ").slice(0, 300) }),
    });
  };

  // From clean each time, so the build doesn't reuse a cache from an earlier one.
  rmSync(".next", { recursive: true, force: true });
  say("next build, from a clean .next ...");
  const build = timed(process.execPath, [NEXT, "build"], appEnv);
  if (options.sections.includes("build")) sample("next build", build);
  if (!build.ok) throw new Error(`next build failed:\n${build.output.slice(-3000)}`);

  // Next 16 no longer prints each route's First Load JS, so this is the whole
  // client bundle on disk, uncompressed. The page loads count what each route sends.
  const clientJs = readdirSync(".next/static", { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".js"))
    .reduce((total, file) => total + statSync(join(".next/static", file)).size, 0);
  if (options.sections.includes("build")) {
    samples.push({ section: "build", name: "client JS in .next/static", run: 1, metrics: { uncompressedBytes: clientJs } });
  }

  if (options.sections.includes("build")) {
    sample("npm run test", timed("npm", ["run", "test"]));
    // Without the incremental file, so each typecheck starts from nothing.
    for (const file of readdirSync(".").filter((name) => name.endsWith(".tsbuildinfo"))) rmSync(file);
    sample("npm run typecheck", timed("npm", ["run", "typecheck"]));
    sample("npm run lint", timed("npm", ["run", "lint"]));
  }
  return { samples, buildOutput: build.output };
}

function readRaw(): Sample[] {
  if (!existsSync(RAW_FILE)) return [];
  return readFileSync(RAW_FILE, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as Sample);
}

/** Refuses to start on a busy machine, unless told to, and says so loudly either way. */
function checkLoad(options: BenchOptions, notes: string[]): void {
  const verdict = loadVerdict(loadavg()[0], cpus().length, options.maxLoad);
  if (!verdict.busy) {
    say(verdict.message);
    return;
  }
  if (!options.allowBusy) throw new Error(`Refused: ${verdict.message}`);
  const warning = `WARNING: started on a busy machine with --allow-busy. ${verdict.message}`;
  console.warn(`\n[bench] ${"!".repeat(72)}\n[bench] ${warning}\n[bench] ${"!".repeat(72)}\n`);
  notes.push(warning);
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  assertNoEnvLocal(readdirSync("."));
  const notes: string[] = [];
  // Read before anything starts: the build itself loads the machine.
  const loads: Record<string, string> = { loadAverageAtStart: loadText() };
  checkLoad(options, notes);
  assertLoopbackPorts(outputOf("docker", ["ps", "--format", "{{.Ports}}"]));
  const { url, publishableKey } = status();
  assertLocalSupabase(url);

  const startedAt = new Date();
  const samples: Sample[] = [];
  let server: ChildProcess | null = null;
  let proxy: ChildProcess | null = null;

  // The hosted-like token check needs the proxy, and the build bakes in its address.
  const needsProxy = options.latencyMs > 0 || options.auth === "hs256";
  const reuse = productionRunning();
  if (reuse && (options.sections.includes("build") || needsProxy)) {
    throw new Error(
      "Refused: production mode already holds port 3100, and the build, --latency and --auth hs256 (the default) need a fresh build. Stop it, or add --skip build --auth es256.",
    );
  }
  if (!reuse && portBusy(PORT)) {
    throw new Error("Refused: port 3100 is in use by something other than production mode. Stop it first.");
  }

  try {
    let serverUrl = url;
    if (needsProxy) {
      if (portBusy(PROXY_PORT)) throw new Error(`Refused: port ${PROXY_PORT}, for the latency proxy, is in use.`);
      proxy = startDetached(
        process.execPath,
        [
          "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON",
          "bench/latencyProxy.ts",
          "--port", String(PROXY_PORT),
          "--delay", String(options.latencyMs),
          "--auth", options.auth,
        ],
        {},
        PROXY_LOG,
      );
      serverUrl = proxyUrl(PROXY_PORT);
      await waitForServer(serverUrl, 10_000);
      if (options.latencyMs > 0) {
        notes.push(
          `Latency: every Supabase request from the app went through bench/latencyProxy.ts on ${serverUrl}, which waits ${options.latencyMs} ms before forwarding each request and ${options.latencyMs} ms before returning each response, so each round trip gained ${2 * options.latencyMs} ms. Next writes NEXT_PUBLIC_SUPABASE_URL into the build for the server and the browser alike, so the browser's own Supabase calls (sign-in) went through it too. The seed did not.`,
        );
      }
    }
    notes.push(
      options.auth === "hs256"
        ? "Token checks as hosted (--auth hs256): the hosted project signs with a legacy HS256 secret, so each getClaims() calls Auth (GET /auth/v1/user). The sandbox signs ES256, so the latency proxy answered the key set request itself with no keys, at once and uncounted, and getClaims() fell back to that same Auth call, through the proxy's delay. Auth from server counts those calls."
        : "Token checks as the sandbox signs them (--auth es256): getClaims() checked each ES256 token locally against the cached key set, with no Auth call, as the hosted project would only after it moves to asymmetric signing keys (P01). Hosted today pays one Auth round trip per check that this run doesn't.",
    );

    const appEnv = {
      NEXT_PUBLIC_SUPABASE_URL: serverUrl,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publishableKey,
      // As in sandbox/cli.ts, so a real key or token in the shell is never used.
      NEXT_PUBLIC_SENTRY_DSN: "",
      SENTRY_AUTH_TOKEN: "",
    };

    let buildOutput = "";
    if (!reuse) {
      const built = buildSamples(options, appEnv);
      samples.push(...built.samples);
      buildOutput = built.buildOutput;
    } else {
      notes.push("The production server sandbox:prod had started was reused, so there are no build timings and no first-hit pass after a fresh start.");
    }

    say(`seeding at scale ${options.scale} ...`);
    const seedArgs = ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", "sandbox/cli.ts", "seed"];
    if (options.scale !== 1) seedArgs.push("--scale", String(options.scale));
    const seed = timed(process.execPath, seedArgs);
    samples.push({ section: "seed", name: `seed at scale ${options.scale}`, run: 1, metrics: { wallMs: seed.ms } });
    if (!seed.ok) throw new Error(`The seed failed:\n${seed.output.slice(-3000)}`);
    snapshotRows();
    const data = rowCounts();
    const accounts = accountIds();
    say(`seeded: ${JSON.stringify(data)}`);

    if (!reuse) {
      say("starting production mode on port 3100 ...");
      server = startDetached(process.execPath, [NEXT, "start", "-H", HOST, "-p", PORT], appEnv, SERVER_LOG);
      await waitForServer(`http://${HOST}:${PORT}`);
    }

    const pgStats = pgStatStatementsAvailable();
    if (!pgStats) notes.push("pg_stat_statements isn't available, so there are no database statement counts; API calls are still counted from the gateway's log.");

    const today = new Date();
    rmSync(RAW_FILE, { force: true });
    const benchConfig = {
      rawFile: RAW_FILE,
      sections: options.sections,
      runs: options.runs,
      navRuns: options.navRuns,
      interactionRuns: options.interactionRuns,
      importRuns: options.importRuns,
      importSizes: options.importSizes,
      authRuns: options.authRuns,
      dbRuns: options.dbRuns,
      shotDir: options.shotDir,
      pgStats,
      freshServer: !reuse,
      month: monthFrom(today, 0),
      lastMonth: monthFrom(today, -1),
      accounts,
    };

    const browserSections = options.sections.filter((section) => section !== "build");
    if (browserSections.length > 0) {
      loads.loadAverageBeforeBrowser = loadText();
      say(`running ${browserSections.join(", ")} in WebKit, load average ${loads.loadAverageBeforeBrowser} ...`);
      const browserRun = spawnSync(
        "npx",
        ["playwright", "test", "--config", "bench/playwright.config.ts"],
        { stdio: "inherit", env: { ...process.env, BENCH_CONFIG: JSON.stringify(benchConfig) } },
      );
      if (browserRun.status !== 0) notes.push("Playwright reported a failure; the samples it recorded before it are kept, and failed runs are counted as failed.");
    }
    samples.push(...readRaw());

    notes.push(
      "Same machine for everything: the Next server, WebKit, Playwright and the Supabase VM share this Mac, so a busy machine slows all of them. Compare runs from the same machine only.",
      "Production mode: next build, then next start, as sandbox:prod serves it.",
      "Content ready is the first animation frame where the route's main content element (bench/routes.ts) is visible, timed from the start of navigation by the page's own clock.",
      "Transferred and JS bytes are the encoded response sizes WebKit reports, up to load and content ready, so later prefetches of sidebar links are left out.",
      "Before each interaction that saves, and each import, the seeded rows are put back from a copy made right after seeding (bench/db.ts), so every run starts from the same rows.",
      "Database counts come from pg_stat_statements, reset before each load, grouped by role: authenticated is the app's PostgREST queries, supabase_auth_admin the auth server's. Utility statements like BEGIN and set_config count too. API calls come from the gateway's access log, told apart by user agent.",
      "The first-hit pass comes after the bench's sign-in, which already loaded /login, /login/mfa and the Overview once.",
      "Screens are timed at laptop width only. Screenshots cover laptop and phone.",
    );

    const finishedAt = new Date();
    const result: BenchResult = {
      schema: 1,
      label: options.label,
      scale: options.scale,
      startedAt: startedAt.toISOString(),
      finishedAt: finishedAt.toISOString(),
      git: gitInfo(),
      machine: machine(loads),
      settings: {
        scale: options.scale,
        latencyMsEachWay: options.latencyMs,
        authCheck: options.auth,
        runs: options.runs,
        navRuns: options.navRuns,
        interactionRuns: options.interactionRuns,
        importRuns: options.importRuns,
        importSizes: options.importSizes.join(", "),
        authRuns: options.authRuns,
        dbRuns: options.dbRuns,
        sections: options.sections.join(", "),
        month: benchConfig.month,
      },
      data,
      buildRoutes: parseBuildRoutes(buildOutput),
      buildOutputTail: buildOutput.split("\n").slice(-60).join("\n"),
      samples,
      notes,
    };

    mkdirSync(options.outDir, { recursive: true });
    const base = join(options.outDir, `${options.label}-${stamp(startedAt)}`);
    writeFileSync(`${base}.json`, `${JSON.stringify(result, null, 2)}\n`);
    writeFileSync(`${base}.md`, renderSummary(result));
    say(`wrote ${base}.json and ${base}.md`);
  } finally {
    if (server !== null && !options.keepServer) {
      say("stopping the production server it started");
      stopGroup(server);
      stopGroup(proxy);
    } else if (server !== null) {
      say("production mode keeps running on port 3100, and any latency proxy with it; npm run sandbox:down stops the server");
      server.unref();
      proxy?.unref();
    } else {
      stopGroup(proxy);
    }
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
