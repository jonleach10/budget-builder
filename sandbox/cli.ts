import { type ChildProcess, execFileSync, spawn, spawnSync } from "node:child_process";
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { copySignInCode } from "./code.ts";
import { flowArgs, playwrightTestArgs } from "./flowArgs.ts";
import {
  APP_URL,
  assertLoopbackPorts,
  assertNoEnvLocal,
  assertOnlyKnownProbes,
  assertSandboxApp,
  PROBE_SEARCH,
} from "./guard.ts";
import {
  assertCanServe,
  assertServerMode,
  developmentPidsFrom,
  isProductionServer,
  listenerPidsFrom,
  listenerPidsFromSs,
  serverModeFrom,
} from "./mode.ts";
import { RATES_SETTING, startRatesStandIn } from "./ratesStandIn.ts";
import { COLLECTOR_KEY, startReportsCollector } from "./reportsCollector.ts";
import { restoreSnapshot, seedDay, seedInputs, seedKey, snapshotKey, takeSnapshot } from "./snapshot.ts";
import { readStatus } from "./status.ts";
import { readTotpSecret, signInNameFrom } from "./users.ts";
import { WEIRD_STATEMENTS, weirdStatements } from "./weird.ts";
import { WEIRD_ROWS, weirdRowsIn } from "./weirdRows.ts";

/**
 * Runs the local sandbox, from the root of a worktree with no `.env.local`.
 * Every Supabase call goes through `--workdir sandbox`, which has no link to the
 * hosted project, and nothing here calls `link` or `db push`. The app server
 * runs beside a loopback stand-in for the rates service (ratesStandIn.ts).
 */

const NETWORK = "budget-builder-sandbox";
const SUPABASE = ["supabase@2.122.0", "--workdir", "sandbox", "--network-id", NETWORK];
/** A Mac runs Docker inside colima. Linux, as on GitHub's machines, has Docker itself, and finds a port's holder with its own tool. */
const ON_MAC = process.platform === "darwin";
const VM_SIZE = ["--vm-type", "vz", "--cpu", "2", "--memory", "4", "--disk", "30"];
const LOOPBACK_NETWORK = "com.docker.network.bridge.host_binding_ipv4=127.0.0.1";

const HOST = "127.0.0.1";
const PORT = "3100";
/**
 * The name the app's server is given for HOST. In the proxy, Next calls any
 * loopback address `localhost`, so a server told another name takes a rewrite to
 * its own page for one to another site, and asks itself for it in a loop.
 */
const SERVER_NAME = "localhost";
/** Makes SERVER_NAME mean HOST, not the IPv6 loopback address. */
const IPV4_FIRST = "--dns-result-order=ipv4first";
const NEXT = "node_modules/next/dist/bin/next";
/** The exit code for SIGTERM. */
const STOPPED = 143;

function run(
  command: string,
  args: readonly string[],
  env: Record<string, string> = {},
): void {
  execFileSync(command, args, {
    stdio: "inherit",
    env: { ...process.env, ...env },
  });
}

function outputOf(command: string, args: readonly string[]): string {
  return execFileSync(command, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function succeeds(command: string, args: readonly string[]): boolean {
  return spawnSync(command, args, { stdio: "ignore" }).status === 0;
}

function status() {
  return readStatus(outputOf("npx", [...SUPABASE, "status", "-o", "env"]));
}

function checkPorts(): void {
  assertLoopbackPorts(outputOf("docker", ["ps", "--format", "{{.Ports}}"]));
}

function up(): void {
  if (ON_MAC && !succeeds("colima", ["status"])) run("colima", ["start", ...VM_SIZE]);

  // Docker's own default bind doesn't reach this network, so it's set here.
  if (!succeeds("docker", ["network", "inspect", NETWORK])) {
    run("docker", ["network", "create", "--opt", LOOPBACK_NETWORK, NETWORK]);
  }

  run("npx", [...SUPABASE, "start"]);
  checkPorts();
}

/**
 * What `ss` on Linux shows listening on the sandbox's port. lsof there misses the
 * app's server: Linux cuts its name to "next-server (v1", and lsof skips a
 * process whose name has a bracket that never closes.
 */
function listeningOnLinux(host: string): string {
  return spawnSync("ss", ["-Hltnp", `src ${host}:${PORT}`], { encoding: "utf8" }).stdout ?? "";
}

function portInUse(): boolean {
  if (!ON_MAC) return listeningOnLinux("") !== "";
  return succeeds("lsof", ["-nP", `-iTCP:${PORT}`, "-sTCP:LISTEN"]);
}

/** Whether the local Supabase stack answers, which needs colima running too. */
function sandboxRunning(): boolean {
  return succeeds("npx", [...SUPABASE, "status"]);
}

/** The processes listening on the sandbox's own address. */
function sandboxListeners(): number[] {
  if (!ON_MAC) return listenerPidsFromSs(listeningOnLinux(HOST));

  const listeners = spawnSync("lsof", ["-nP", "-t", `-iTCP@${HOST}:${PORT}`, "-sTCP:LISTEN"], {
    encoding: "utf8",
  }).stdout;
  return listenerPidsFrom(listeners ?? "");
}

/**
 * The production server's process ID, found through the port itself. The
 * sandbox is shared by every worktree, so a file kept in one worktree can't be
 * seen from another, and the port can. Only a process listening on the
 * sandbox's own address, that ps shows as a server sandbox:prod started, counts.
 */
function productionPid(): number | null {
  for (const pid of sandboxListeners()) {
    const psLine = spawnSync("ps", ["-p", String(pid), "-o", "pid=,pgid=,command="], {
      encoding: "utf8",
    }).stdout;
    if (isProductionServer((psLine ?? "").trim())) return pid;
  }
  return null;
}

function pause(milliseconds: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, milliseconds);
}

/** Signals the server's whole process group, so no worker keeps the port. */
function signalProduction(pid: number, signal: NodeJS.Signals): void {
  try {
    process.kill(-pid, signal);
  } catch {
    // It has already ended.
  }
}

function stopProduction(): void {
  const pid = productionPid();
  if (pid === null) return;

  console.log("Stopping production mode.");
  signalProduction(pid, "SIGTERM");

  for (let waited = 0; productionPid() !== null && waited < 10_000; waited += 250) {
    pause(250);
  }

  const stillServing = productionPid();
  if (stillServing !== null) signalProduction(stillServing, "SIGKILL");
}

/**
 * The development server's processes, found through the port like the
 * production server's, so a stop from any worktree reaches it.
 */
function developmentPids(): number[] {
  const psLine = (pid: number | string) =>
    (spawnSync("ps", ["-p", String(pid), "-o", "pid=,ppid=,command="], { encoding: "utf8" }).stdout ?? "").trim();

  return sandboxListeners().flatMap((pid) => {
    const listener = psLine(pid);
    const parentPid = listener.split(/\s+/)[1] ?? "";
    return developmentPidsFrom(listener, /^\d+$/.test(parentPid) ? psLine(parentPid) : "");
  });
}

/** Signals each process by its own ID, as they share their terminal's group. */
function signalEach(pids: readonly number[], signal: NodeJS.Signals): void {
  for (const pid of pids) {
    try {
      process.kill(pid, signal);
    } catch {
      // It has already ended.
    }
  }
}

function stopDevelopment(): void {
  const pids = developmentPids();
  if (pids.length === 0) return;

  console.log("Stopping development mode.");
  signalEach(pids, "SIGTERM");

  const holdsPort = () => sandboxListeners().some((pid) => pids.includes(pid));
  for (let waited = 0; holdsPort() && waited < 10_000; waited += 250) {
    pause(250);
  }

  // A worker whose next dev has ended keeps the port, so it's stopped too.
  const left = sandboxListeners().filter((pid) => pids.includes(pid));
  signalEach([...developmentPids(), ...left], "SIGKILL");
}

function stopServers(): void {
  stopProduction();
  stopDevelopment();
}

function down(): void {
  stopServers();
  run("npx", [...SUPABASE, "stop"]);
  if (ON_MAC) run("colima", ["stop"]);
  // sandbox:prod can start its server while the sandbox stops, too late for
  // the search above. It checks the sandbox once its server listens, so a
  // server that wasn't listening yet stops itself, and one that was is found here.
  stopServers();
}

function playwright(
  project: string,
  env: Record<string, string> = {},
  filters: readonly string[] = [],
): void {
  run("npx", playwrightTestArgs(project, filters), env);
}

/** What psql said, from a failed `docker exec`, or the error itself. */
function errorText(error: unknown): string {
  const stderr = error instanceof Error && "stderr" in error ? String(error.stderr).trim() : "";
  return stderr || (error instanceof Error ? error.message : String(error));
}

/** The local stack's address and keys, for a run that calls its API itself. */
function supabaseEnv(): Record<string, string> {
  const { url, publishableKey, secretKey } = status();
  return {
    SANDBOX_URL: url,
    SANDBOX_PUBLISHABLE_KEY: publishableKey,
    SANDBOX_SECRET_KEY: secretKey,
  };
}

/** The key for rows seeded now, by this worktree's code. */
function currentSeedKey(): string {
  return seedKey(seedDay(), seedInputs());
}

/**
 * Resets the database and seeds it through the import. The default seed is
 * then copied, so flows can put it back without seeding again. A reset drops
 * any earlier copy, so weird rows and scaled seeds leave none.
 */
function seed(weirdRows: readonly string[] = [], scale = ""): void {
  const key = currentSeedKey();
  run("npx", [...SUPABASE, "db", "reset", "--local"]);
  checkPorts();

  playwright("seed", {
    ...supabaseEnv(),
    SANDBOX_WEIRD_ROWS: weirdRows.join(","),
    SANDBOX_SCALE: scale,
  });

  if (weirdRows.length === 0 && scale === "") {
    try {
      takeSnapshot(key);
      console.log("Copied the seeded rows, for flows to put back.");
    } catch (error) {
      // The seed itself worked; flows will just seed afresh next time.
      const detail = errorText(error);
      console.warn(`Couldn't copy the seeded rows, so the next flows run seeds afresh: ${detail}`);
    }
  }
}

/** Why the snapshot can't be used, or null after putting its rows back. */
function restoreSeed(): string | null {
  checkPorts();
  const stored = snapshotKey();
  if (stored === null) return "there's no copy of seeded rows";
  if (stored !== currentSeedKey()) {
    return "the copy was seeded on another day or by other code";
  }

  const started = performance.now();
  try {
    restoreSnapshot();
  } catch (error) {
    const detail = errorText(error);
    return `putting the copy back failed, and changed nothing: ${detail}`;
  }
  console.log(`Put the seeded rows back in ${((performance.now() - started) / 1000).toFixed(1)} s.`);
  return null;
}

/** `--scale n` makes about n times the default rows, for the benchmark. */
function scaleFrom(args: readonly (string | undefined)[]): string {
  const index = args.indexOf("--scale");
  if (index === -1) return "";
  const scale = args[index + 1] ?? "";
  if (!(Number(scale) >= 1)) throw new Error("Give --scale a number of 1 or more.");
  return scale;
}

function isOneOf(names: readonly string[]) {
  return (name: string) => names.includes(name);
}

/**
 * Odd states on request. Weird rows reseed from scratch with them applied.
 * Weird statements are written as files to import by hand, never imported here.
 */
function weird(...args: (string | undefined)[]): void {
  const names = args.filter((name): name is string => Boolean(name));
  const known = [...WEIRD_STATEMENTS, ...WEIRD_ROWS];
  const unknown = names.filter((name) => !isOneOf(known)(name));

  if (names.length === 0 || unknown.length > 0) {
    throw new Error(`Name one or more of: ${known.join(", ")}.`);
  }

  const rows = weirdRowsIn(names);
  if (rows.length > 0) seed(rows);

  const statements = WEIRD_STATEMENTS.filter(isOneOf(names));
  if (statements.length === 0) return;

  const folder = process.env.SANDBOX_WEIRD_DIR ?? "sandbox/.weird";
  mkdirSync(folder, { recursive: true });
  const today = new Date().toLocaleDateString("en-CA");
  for (const { name, text } of weirdStatements(today, statements)) {
    const path = join(folder, name);
    writeFileSync(path, text);
    console.log(path);
  }
}

/**
 * The app's settings, read from the local stack, which the guard checks. The
 * Sentry ones are always set, so a real key or token in the shell is never used.
 */
function appEnv({ reports = false } = {}): Record<string, string> {
  const { url, publishableKey } = status();

  return {
    NEXT_PUBLIC_SUPABASE_URL: url,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publishableKey,
    NEXT_PUBLIC_SENTRY_DSN: reports ? COLLECTOR_KEY : "",
    SENTRY_AUTH_TOKEN: "",
  };
}

/**
 * Starts the rates stand-in in this process, and the error reports collector if
 * asked for, then the app server `serve` starts, with FX_RATES_URL set to the
 * stand-in. When the server ends, this process ends, and the stand-ins with it.
 * If one can't start, the server never does, so the sandbox's app never asks
 * the real rates service.
 */
function withStandIns(
  serve: (env: Record<string, string>) => ChildProcess,
  { reports = false } = {},
): void {
  Promise.all([startRatesStandIn(), reports ? startReportsCollector() : null])
    .then(([standIn, collector]) => {
      console.log(`Rates stand-in on ${standIn.url}`);
      if (collector !== null) console.log(`Error reports go to ${collector.url}/reports`);
      const server = serve({ [RATES_SETTING]: standIn.url });
      server.on("exit", (code) => {
        // Next exits with 143 when it's stopped, from here or from sandbox:down.
        process.exit(code === null || code === STOPPED ? 0 : code);
      });
    })
    .catch((error: unknown) => {
      console.error(error instanceof Error ? error.message : error);
      process.exit(1);
    });
}

/** Keeps any options the terminal already sets. */
function nodeOptions(): string {
  return [process.env.NODE_OPTIONS, IPV4_FIRST].filter(Boolean).join(" ");
}

/** Stays running until Control-C, which the terminal sends the server too. */
function dev(): void {
  const env = appEnv();

  withStandIns((ratesEnv) => {
    const server = spawn("npx", ["next", "dev", "-H", SERVER_NAME, "-p", PORT], {
      stdio: "inherit",
      env: { ...process.env, ...env, ...ratesEnv, NODE_OPTIONS: nodeOptions() },
    });
    // Waits for the server to stop, so the stand-in outlives it.
    process.on("SIGINT", () => {});
    process.on("SIGTERM", () => server.kill("SIGTERM"));
    process.on("SIGHUP", () => server.kill("SIGTERM"));
    return server;
  });
}

/**
 * Builds the app and serves the build on the sandbox's port, from a running
 * sandbox. Stays running, like the dev server, until Control-C or sandbox:down.
 * With --reports, the build has a made-up Sentry key, and a collector in this
 * process gets the error reports. Without it the build has none.
 */
function prod(...flags: (string | undefined)[]): void {
  if (portInUse()) {
    throw new Error(
      `Refused: port ${PORT} is in use. Stop the server on it with Control-C in its terminal first.`,
    );
  }

  checkPorts();
  const reports = flags.includes("--reports");
  // The build writes these settings into the browser code, so it gets them too.
  const env = appEnv({ reports });
  run(process.execPath, [NEXT, "build"], env);
  // sandbox:down finds no server to stop during the build, so check again.
  assertCanServe({ sandboxRunning: sandboxRunning(), portInUse: portInUse() });

  withStandIns((ratesEnv) => {
    const server = spawn(process.execPath, [NEXT, "start", "-H", SERVER_NAME, "-p", PORT], {
      stdio: "inherit",
      // Its own process group, so a stop reaches every process it starts, and
      // ps can tell it from the dev server's worker, which Next titles the same.
      detached: true,
      env: { ...process.env, ...env, ...ratesEnv, NODE_OPTIONS: nodeOptions() },
    });
    const pid = server.pid;
    if (pid === undefined) throw new Error("The production server didn't start.");

    const stop = () => signalProduction(pid, "SIGTERM");
    process.on("SIGINT", stop);
    process.on("SIGTERM", stop);
    process.on("SIGHUP", stop);

    // sandbox:down can stop the sandbox after the check above but before the
    // server listens, when its search can't see the server. down searches again
    // once the sandbox has stopped, so one more check once it listens closes the gap.
    let refused = false;
    const listening = setInterval(() => {
      if (productionPid() === null) return;
      clearInterval(listening);
      if (sandboxRunning()) return;

      refused = true;
      console.error(
        "Refused: the sandbox stopped while the server started, so the server was stopped. Start it with npm run sandbox:up.",
      );
      stop();
    }, 250);

    // Runs before the stand-in's own exit handler, so a refusal exits with 1.
    server.on("exit", () => {
      clearInterval(listening);
      if (refused) process.exit(1);
    });
    return server;
  }, { reports });
}

/** Flows and screenshots use whatever holds the port, so check it's the mode asked for. */
function checkedMode(flags: readonly (string | undefined)[]) {
  const mode = serverModeFrom(flags);
  assertServerMode(mode, productionPid() !== null);
  return mode;
}

/**
 * One screen by default, because a tall page gets too small to read. `--as`
 * takes the user to sign in as: owner, the default, us-only-owner or new-owner.
 */
function shot(path: string | undefined, ...flags: (string | undefined)[]): void {
  if (!path?.startsWith("/")) {
    throw new Error("Give a page path, such as /transactions?month=2026-10.");
  }

  const as = signInNameFrom(flags);
  checkedMode(flags);
  const project = flags.includes("--phone") ? "shot-phone" : "shot-desktop";
  playwright(project, {
    SANDBOX_SHOT_PATH: path,
    SANDBOX_SHOT_FULL: flags.includes("--full") ? "yes" : "",
    SANDBOX_AS: as,
  });
}

/**
 * Puts a seeded user's current sign-in code on the clipboard, for signing in
 * by hand. It reads only this worktree's key file, and starts nothing.
 */
function code(name: string | undefined): void {
  const said = copySignInCode(name, {
    readKey: readTotpSecret,
    copy: (text) => execFileSync("pbcopy", [], { input: text, stdio: ["pipe", "ignore", "inherit"] }),
    nowSeconds: Date.now() / 1000,
  });
  console.log(said);
}

/**
 * The launch check's gate. It starts nothing, and prints one line only when
 * every check passes. It sees the port at this moment only: a server from
 * another worktree can take it later, so each agent starts its own server with
 * sandbox:prod, which refuses a busy port before and after its build.
 *
 * sandbox:guard [-- [<address>] [--left <probe> ...]]
 *
 * --left is for the run's own agents: the probes an agent before them reported
 * as left behind, because deleting them was refused.
 */
function guard(...args: (string | undefined)[]): void {
  const given = args.filter((arg): arg is string => Boolean(arg));
  const at = given.includes("--left") ? given.indexOf("--left") : given.length;
  const addresses = given.slice(0, at);
  for (const address of addresses.length > 0 ? addresses : [APP_URL]) assertSandboxApp(address);
  checkPorts();
  status(); // Refuses anything but the local Supabase.
  if (portInUse()) {
    throw new Error(
      `Refused: port ${PORT} is in use. Stop the server on it with Control-C in its terminal first.`,
    );
  }
  // New files count too, because the build would take them in.
  if (outputOf("git", ["status", "--porcelain"]).trim() !== "") {
    throw new Error(
      "Refused: this checkout has changes or new files that aren't committed, so a report couldn't say what it attacked.",
    );
  }
  assertOnlyKnownProbes(outputOf("git", PROBE_SEARCH).split("\n").filter(Boolean), given.slice(at + 1));
  const commit = outputOf("git", ["rev-parse", "HEAD"]).trim();
  const checkout = outputOf("git", ["rev-parse", "--show-toplevel"]).trim();
  console.log(JSON.stringify({ result: "passed", app: APP_URL, commit, checkout }));
}

/**
 * Checks the owner's restore script against the local API, starting from the
 * seeded rows. It empties the local database, so the next flows run puts them back.
 */
function restore(): void {
  const reason = restoreSeed();
  if (reason !== null) {
    console.log(`Seeding afresh: ${reason}.`);
    seed();
  }
  playwright("restore", supabaseEnv());
}

/** Everything from a cold start. Stays running, because the dev server does. */
function start(): void {
  up();
  seed();
  dev();
}

const COMMANDS: Record<string, (...args: (string | undefined)[]) => void> = {
  start,
  up,
  down,
  seed: (...args) => seed([], scaleFrom(args)),
  dev,
  prod,
  shot,
  code,
  guard,
  weird,
  restore,
  // Flows save edits, so each run starts from the seeded rows: put back from
  // the copy when it matches this code and day, or seeded afresh. --reseed
  // always seeds afresh. Names after the flags pick spec files.
  flows: (...args) => {
    const { reseed, reports, specs } = flowArgs(args);
    const mode = checkedMode(args);
    const reason = reseed ? "--reseed asked for it" : restoreSeed();
    if (reason !== null) {
      console.log(`Seeding afresh: ${reason}.`);
      seed();
    }
    // Flows sign in their own users, whatever a shot ran as.
    playwright("flows", { SANDBOX_MODE: mode, SANDBOX_REPORTS: reports ? "yes" : "", SANDBOX_AS: "" }, specs);
  },
};

function main(): void {
  const [name, ...args] = process.argv.slice(2);
  const command = COMMANDS[name];

  if (command === undefined) {
    throw new Error(`Use one of: ${Object.keys(COMMANDS).join(", ")}.`);
  }

  assertNoEnvLocal(readdirSync("."));
  command(...args);
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
