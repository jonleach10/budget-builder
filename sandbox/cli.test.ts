import { EventEmitter } from "node:events";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Runs sandbox/cli.ts as `sandbox:down`, `sandbox:prod` and `sandbox:guard`
 * against a fake machine: a process table, the processes listening on
 * 127.0.0.1:3100, whether the local stack runs, its published ports, and the
 * checkout's files and changes. lsof, ss, ps, npx, git and colima are stubbed, and a
 * signal ends exactly the process it's sent to, so a worker left behind by a
 * stop that only reached `next dev` keeps the port, as it does for real.
 */

const child = vi.hoisted(() => ({
  execFileSync: vi.fn(),
  spawnSync: vi.fn(),
  spawn: vi.fn(),
}));
vi.mock("node:child_process", () => child);

// Running the tests from a checkout with .env.local mustn't refuse the command.
const folder = vi.hoisted(() => ({ files: [] as string[] }));
vi.mock("node:fs", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:fs")>()),
  readdirSync: () => folder.files,
}));

// The server waits for the rates stand-in, which ratesStandIn.test.ts covers.
vi.mock("./ratesStandIn.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./ratesStandIn.ts")>()),
  startRatesStandIn: async () => ({
    url: "http://127.0.0.1:1/v2/providers/ecb/rates",
    close: async () => {},
  }),
}));

// The collector is covered by reportsCollector.test.ts.
const startReportsCollector = vi.hoisted(() => vi.fn());
vi.mock("./reportsCollector.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./reportsCollector.ts")>()),
  startReportsCollector,
}));

type FakeProcess = { pid: number; ppid: number; pgid: number; command: string };

const SHELL = 11690;
const DEV_PARENT: FakeProcess = {
  pid: 11746,
  ppid: 11703,
  pgid: SHELL,
  command: "/usr/local/bin/node /repo/node_modules/.bin/next dev -H 127.0.0.1 -p 3100",
};
// next dev forks the worker that listens, and Next titles it like a built server.
const DEV_WORKER: FakeProcess = { pid: 11759, ppid: 11746, pgid: SHELL, command: "next-server (v16.4.6)" };
const LAUNCHING_SHELL: FakeProcess = { pid: 11703, ppid: SHELL, pgid: SHELL, command: "npm run sandbox:start" };
// sandbox:prod starts its server in a process group of its own.
const PROD_SERVER: FakeProcess = { pid: 95243, ppid: 95240, pgid: 95243, command: "next-server (v16.4.6)" };

const STATUS_ENV = [
  'API_URL="http://127.0.0.1:54321"',
  'PUBLISHABLE_KEY="sb_publishable_synthetic"',
  'SECRET_KEY="sb_secret_synthetic"',
].join("\n");
const DOCKER_PORTS = "127.0.0.1:54321->8000/tcp, 127.0.0.1:54322->5432/tcp";
const COMMIT = "0123456789abcdef0123456789abcdef01234567";
const CHECKOUT = "/made-up/checkout";
const PROBE = "sandbox/flows/launch-probe-bugs-a.spec.ts";

let processes: Map<number, FakeProcess>;
let listening: number[];
let stackUp: boolean;
let dockerPorts: string;
let changedFiles: string;
let probesLeft: string;
let signals: [number, string][];

function start(...started: FakeProcess[]): void {
  for (const fake of started) processes.set(fake.pid, fake);
}

function listen(pid: number): void {
  listening.push(pid);
}

function end(pid: number): void {
  processes.delete(pid);
  listening = listening.filter((listener) => listener !== pid);
}

function psLine(pid: string, format: string): string {
  const fake = processes.get(Number(pid));
  if (fake === undefined) return "";
  const second = format.startsWith("pid=,ppid=") ? fake.ppid : fake.pgid;
  return `${fake.pid} ${second} ${fake.command}\n`;
}

function fakeSpawnSync(command: string, args: readonly string[]) {
  if (command === "lsof" && args.includes("-t")) {
    return { status: listening.length > 0 ? 0 : 1, stdout: listening.map((pid) => `${pid}\n`).join("") };
  }
  if (command === "lsof") return { status: listening.length > 0 ? 0 : 1, stdout: "" };
  if (command === "ss") {
    const line = (pid: number) => `LISTEN 0 511 127.0.0.1:3100 0.0.0.0:* users:(("next-server (v1",pid=${pid},fd=21))\n`;
    return { status: 0, stdout: listening.map(line).join("") };
  }
  if (command === "ps") return { status: 0, stdout: psLine(args[1], args[3]) };
  if (command === "npx" && args.includes("status")) return { status: stackUp ? 0 : 1, stdout: "" };
  return { status: 0, stdout: "" };
}

let onBuild: () => void;

function fakeExecFileSync(command: string, args: readonly string[]): string {
  if (command === "npx" && args.includes("stop")) {
    if (!stackUp) throw new Error("failed to connect to the docker API");
    stackUp = false;
    return "";
  }
  if (command === "npx" && args.includes("status")) {
    if (!stackUp) throw new Error("supabase start is not running.");
    return STATUS_ENV;
  }
  if (command === "docker") return dockerPorts;
  if (command === "git" && args[0] === "status") {
    return args.includes("--untracked-files=no") ? changedFiles.replace(/^\?\?.*\n/gm, "") : changedFiles;
  }
  if (command === "git" && args[0] === "ls-files") return probesLeft;
  if (command === "git" && args[0] === "rev-parse") return `${args[1] === "HEAD" ? COMMIT : CHECKOUT}\n`;
  if (args.includes("build")) onBuild();
  return "";
}

function fakeKill(pid: number, signal?: string | number): true {
  signals.push([pid, String(signal)]);
  const targets = pid < 0 ? [...processes.values()].filter((p) => p.pgid === -pid).map((p) => p.pid) : [pid];
  if (targets.every((target) => !processes.has(target))) {
    throw Object.assign(new Error("kill ESRCH"), { code: "ESRCH" });
  }
  for (const target of targets) end(target);
  return true;
}

const SIGNALS: readonly NodeJS.Signals[] = ["SIGINT", "SIGTERM", "SIGHUP"];

function dropHandlersAdded<S extends NodeJS.Signals>(name: S, before: readonly unknown[]): void {
  for (const handler of process.listeners(name)) {
    if (!before.includes(handler)) process.removeListener(name, handler);
  }
}
let argv: string[];
let handlersBefore: Map<NodeJS.Signals, unknown[]>;
let exit: ReturnType<typeof vi.spyOn>;
let log: ReturnType<typeof vi.spyOn>;
let error: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  processes = new Map();
  listening = [];
  stackUp = true;
  dockerPorts = DOCKER_PORTS;
  changedFiles = "";
  probesLeft = "";
  folder.files = [];
  signals = [];
  onBuild = () => {};
  argv = process.argv;
  handlersBefore = new Map(SIGNALS.map((name) => [name, [...process.listeners(name)]]));

  child.spawnSync.mockImplementation(fakeSpawnSync);
  child.execFileSync.mockImplementation(fakeExecFileSync);
  vi.spyOn(process, "kill").mockImplementation(fakeKill as typeof process.kill);
  exit = vi.spyOn(process, "exit").mockImplementation((() => undefined) as typeof process.exit);
  log = vi.spyOn(console, "log").mockImplementation(() => {});
  error = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  process.argv = argv;
  // sandbox:prod listens for Control-C and stops; leave no handler behind.
  for (const name of SIGNALS) dropHandlersAdded(name, handlersBefore.get(name) ?? []);
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  child.spawnSync.mockReset();
  child.execFileSync.mockReset();
  child.spawn.mockReset();
});

/** Runs the sandbox command, as `npm run sandbox:<name> -- <flags>` does. */
async function sandbox(name: string, ...flags: string[]): Promise<void> {
  process.argv = [argv[0], "sandbox/cli.ts", name, ...flags];
  vi.resetModules();
  await import("./cli.ts");
}

// A Mac runs Docker inside colima. GitHub's Linux machines have Docker itself.
describe("the machine", () => {
  const platform = Object.getOwnPropertyDescriptor(process, "platform") as PropertyDescriptor;

  /** Runs the command as on this platform, and gives the first arguments of each call to a tool. */
  async function callsOn(name: NodeJS.Platform, command: string) {
    Object.defineProperty(process, "platform", { ...platform, value: name });
    await sandbox(command);
    return (tool: string) =>
      [...child.spawnSync.mock.calls, ...child.execFileSync.mock.calls]
        .filter(([called]) => called === tool)
        .map(([, args]) => args.slice(0, 2).join(" "));
  }

  /** Nothing has run yet: colima is stopped, and the network isn't there. */
  function coldMachine(): void {
    child.spawnSync.mockImplementation((command: string, args: readonly string[]) =>
      command === "colima" || command === "docker" ? { status: 1, stdout: "" } : fakeSpawnSync(command, args),
    );
  }

  afterEach(() => {
    Object.defineProperty(process, "platform", platform);
  });

  it("starts colima on a Mac, and stops it", async () => {
    coldMachine();
    expect((await callsOn("darwin", "up"))("colima")).toEqual(["status", "start --vm-type"]);

    child.spawnSync.mockClear();
    child.execFileSync.mockClear();
    expect((await callsOn("darwin", "down"))("colima")).toEqual(["stop"]);
    expect(error).not.toHaveBeenCalled();
  });

  it("never calls colima on Linux", async () => {
    coldMachine();
    expect((await callsOn("linux", "up"))("colima")).toEqual([]);
    expect((await callsOn("linux", "down"))("colima")).toEqual([]);
    expect(stackUp).toBe(false);
    expect(error).not.toHaveBeenCalled();
  });

  // The address matters: another project's server can hold the port on every address.
  it.each([
    ["darwin", "lsof", "ss", ["-nP", "-t", "-iTCP@127.0.0.1:3100", "-sTCP:LISTEN"]],
    ["linux", "ss", "lsof", ["-Hltnp", "src 127.0.0.1:3100"]],
  ] as const)("finds the production server on %s with %s", async (name, used, unused, search) => {
    start(PROD_SERVER);
    listen(PROD_SERVER.pid);
    const calls = await callsOn(name, "down");

    expect(signals[0]).toEqual([-PROD_SERVER.pid, "SIGTERM"]);
    expect(child.spawnSync).toHaveBeenCalledWith(used, search, expect.anything());
    expect(calls(unused)).toEqual([]);
  });

  it.each(["darwin", "linux"] as const)("puts the sandbox on its own loopback network on %s", async (name) => {
    coldMachine();
    await callsOn(name, "up");

    expect(child.execFileSync).toHaveBeenCalledWith(
      "docker",
      [
        "network",
        "create",
        "--opt",
        "com.docker.network.bridge.host_binding_ipv4=127.0.0.1",
        "budget-builder-sandbox",
      ],
      expect.anything(),
    );
  });

  it.each(["darwin", "linux"] as const)("refuses a port open to other machines on %s", async (name) => {
    child.execFileSync.mockImplementation((command: string, args: readonly string[]) =>
      command === "docker"
        ? "127.0.0.1:54321->8000/tcp, 0.0.0.0:54322->5432/tcp"
        : fakeExecFileSync(command, args),
    );
    await callsOn(name, "up");

    expect(error).toHaveBeenCalledWith("Refused: port 54322 isn't on loopback only.");
    expect(exit).toHaveBeenCalledWith(1);
  });
});

describe("sandbox:down", () => {
  it("stops a running dev server and its worker, by their own IDs", async () => {
    start(LAUNCHING_SHELL, DEV_PARENT, DEV_WORKER);
    listen(DEV_WORKER.pid);

    await sandbox("down");

    expect(listening).toEqual([]);
    expect(processes.has(DEV_PARENT.pid)).toBe(false);
    expect(signals).toEqual([
      [DEV_PARENT.pid, "SIGTERM"],
      [DEV_WORKER.pid, "SIGTERM"],
    ]);
    expect(log).toHaveBeenCalledWith("Stopping development mode.");
    // The terminal that started it shares its group, and is left alone.
    expect(processes.has(LAUNCHING_SHELL.pid)).toBe(true);
    expect(stackUp).toBe(false);
    expect(exit).not.toHaveBeenCalled();
  });

  it("stops a dev server left running after the stack was stopped", async () => {
    start(LAUNCHING_SHELL, DEV_PARENT, DEV_WORKER);
    listen(DEV_WORKER.pid);
    stackUp = false;

    await sandbox("down");

    expect(listening).toEqual([]);
    expect(processes.has(DEV_PARENT.pid)).toBe(false);
    expect(log).toHaveBeenCalledWith("Stopping development mode.");
    // supabase stop still fails on a stopped stack, as it did before.
    expect(error).toHaveBeenCalledWith("failed to connect to the docker API");
    expect(exit).toHaveBeenCalledWith(1);
  });

  it("leaves alone a server on the port that isn't the sandbox's", async () => {
    const foreign: FakeProcess = { pid: 48213, ppid: 1, pgid: 48213, command: "/usr/bin/python3 -m http.server 3100" };
    start(foreign);
    listen(foreign.pid);

    await sandbox("down");

    expect(signals).toEqual([]);
    expect(listening).toEqual([foreign.pid]);
    expect(log).not.toHaveBeenCalled();
  });
});

describe("sandbox:guard", () => {
  it("prints one line, with the app's address, the commit and the folder, when every check passes", async () => {
    await sandbox("guard");

    expect(log.mock.calls).toEqual([
      [JSON.stringify({ result: "passed", app: "http://127.0.0.1:3100", commit: COMMIT, checkout: CHECKOUT })],
    ]);
    expect(error).not.toHaveBeenCalled();
    expect(exit).not.toHaveBeenCalled();
  });

  it("starts, stops and seeds nothing", async () => {
    await sandbox("guard");

    const ran = child.execFileSync.mock.calls.map(([command, args]) => `${command} ${args[0]} ${args.at(-1)}`);
    expect(ran).toEqual([
      "docker ps {{.Ports}}",
      "npx supabase@2.122.0 env",
      "git status --porcelain",
      "git ls-files :(glob)**/launch-probe-*/**",
      "git rev-parse HEAD",
      "git rev-parse --show-toplevel",
    ]);
    expect(child.spawn.mock.calls.length).toBe(0);
    expect(signals).toEqual([]);
  });

  it("passes with a probe the run left behind, once it's named", async () => {
    probesLeft = `${PROBE}\n`;

    await sandbox("guard", "--left", PROBE);

    expect(log).toHaveBeenCalledOnce();
    expect(error).not.toHaveBeenCalled();
  });

  it("still checks an address given before --left", async () => {
    await sandbox("guard", "http://127.0.0.1:3000", "--left", PROBE);

    expect(log).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledWith(expect.stringMatching(/sandbox's app/));
  });

  type Fault = { name: string; address?: string; set?: () => void; says: RegExp };
  const faults: Fault[] = [
    { name: "a hosted address", address: "https://budget-builder.example.com", says: /sandbox's app/ },
    { name: "the port that shows real rows", address: "http://127.0.0.1:3000", says: /sandbox's app/ },
    {
      name: "a server already on the port",
      set: () => {
        start(PROD_SERVER);
        listen(PROD_SERVER.pid);
      },
      says: /port 3100 is in use/,
    },
    {
      name: "changes that aren't committed",
      set: () => {
        changedFiles = " M app/layout.tsx\n";
      },
      says: /aren't committed/,
    },
    {
      name: "a new file that isn't committed, which the build would take in",
      set: () => {
        changedFiles = "?? app/new-screen/page.tsx\n";
      },
      says: /aren't committed/,
    },
    {
      name: "a probe from an earlier run",
      set: () => {
        probesLeft = `${PROBE}\n`;
      },
      says: /sandbox\/flows\/launch-probe-bugs-a\.spec\.ts/,
    },
    {
      name: "a database open to the network",
      set: () => {
        dockerPorts = "127.0.0.1:54321->8000/tcp, 0.0.0.0:54322->5432/tcp";
      },
      says: /54322/,
    },
    {
      name: "a sandbox that isn't running",
      set: () => {
        stackUp = false;
      },
      says: /not running/,
    },
    {
      name: "a folder with .env.local",
      set: () => {
        folder.files = ["package.json", ".env.local"];
      },
      says: /\.env\.local/,
    },
  ];

  it.each(faults)("refuses $name, and prints no line to pass on", async ({ address, set, says }) => {
    set?.();

    await sandbox("guard", ...(address === undefined ? [] : [address]));

    expect(log).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledWith(expect.stringMatching(says));
    expect(exit).toHaveBeenCalledWith(1);
  });
});

function fakeServer() {
  const server = Object.assign(new EventEmitter(), { pid: PROD_SERVER.pid });
  child.spawn.mockReturnValue(server);
  return server;
}

describe("the server's address", () => {
  // The name alone could mean the IPv6 loopback address, and without a name
  // Next listens to the whole network.
  it.each(["dev", "prod"])("is localhost, read as 127.0.0.1, for sandbox:%s", async (command) => {
    vi.useFakeTimers();
    vi.stubEnv("NODE_OPTIONS", "--max-old-space-size=4096");
    const server = fakeServer();

    await sandbox(command);
    await vi.advanceTimersByTimeAsync(0);

    // Picked out, so a failure doesn't print the rest of the environment.
    const [, args, { env }] = child.spawn.mock.calls[0];
    expect(args.slice(-4)).toEqual(["-H", "localhost", "-p", "3100"]);
    expect(env.NODE_OPTIONS).toBe("--max-old-space-size=4096 --dns-result-order=ipv4first");
    server.emit("exit", 0);
  });
});

describe("sandbox:prod", () => {
  it("doesn't start the server when the sandbox stopped during the build", async () => {
    onBuild = () => {
      stackUp = false;
    };

    await sandbox("prod");

    // Counted, not matched, so a failure doesn't print the environment it was given.
    expect(child.spawn.mock.calls.length).toBe(0);
    expect(error).toHaveBeenCalledWith(
      "Refused: the sandbox stopped during the build, so the server didn't start. Start it with npm run sandbox:up.",
    );
    expect(exit).toHaveBeenCalledWith(1);
  });

  it("stops the server when the sandbox stopped while it started", async () => {
    vi.useFakeTimers();
    const server = fakeServer();
    await sandbox("prod");
    await vi.advanceTimersByTimeAsync(0);
    expect(child.spawn.mock.calls.length).toBe(1);

    // sandbox:down stops the stack after the check, before the server listens,
    // so neither of its searches finds the server.
    stackUp = false;
    vi.advanceTimersByTime(250);
    expect(signals).toEqual([]);

    start(PROD_SERVER);
    listen(PROD_SERVER.pid);
    vi.advanceTimersByTime(250);

    expect(signals).toEqual([[-PROD_SERVER.pid, "SIGTERM"]]);
    expect(listening).toEqual([]);
    expect(error).toHaveBeenCalledWith(
      "Refused: the sandbox stopped while the server started, so the server was stopped. Start it with npm run sandbox:up.",
    );

    // The first exit is the one that ends the real process.
    server.emit("exit", 143);
    expect(exit).toHaveBeenNthCalledWith(1, 1);
  });

  describe("error reports", () => {
    /** The Sentry settings the build and the server each got. */
    async function sentrySettings(...flags: string[]) {
      vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "https://realkey@o0.ingest.example.com/1");
      vi.stubEnv("SENTRY_AUTH_TOKEN", "a-real-token");
      startReportsCollector.mockReset();
      startReportsCollector.mockResolvedValue({ url: "http://127.0.0.1:3101", close: async () => {} });
      fakeServer();
      await sandbox("prod", ...flags);
      await vi.waitFor(() => expect(child.spawn.mock.calls.length).toBe(1));
      vi.unstubAllEnvs();

      const build = child.execFileSync.mock.calls.find(([, args]) => args.includes("build"));
      return [build?.[2].env, child.spawn.mock.calls[0][2].env].map((env) => ({
        key: env.NEXT_PUBLIC_SENTRY_DSN,
        token: env.SENTRY_AUTH_TOKEN,
      }));
    }

    it("are off by default, even with a key and token set in the shell", async () => {
      expect(await sentrySettings()).toEqual([
        { key: "", token: "" },
        { key: "", token: "" },
      ]);
      expect(startReportsCollector).not.toHaveBeenCalled();
    });

    it("go to the collector on this machine with --reports", async () => {
      const key = "http://madeupkey@127.0.0.1:3101/1";
      expect(await sentrySettings("--reports")).toEqual([
        { key, token: "" },
        { key, token: "" },
      ]);
      expect(startReportsCollector).toHaveBeenCalledOnce();
    });
  });

  it("keeps serving when the sandbox still runs once the server listens", async () => {
    vi.useFakeTimers();
    const server = fakeServer();
    await sandbox("prod");
    await vi.advanceTimersByTimeAsync(0);
    expect(child.spawn.mock.calls.length).toBe(1);

    start(PROD_SERVER);
    listen(PROD_SERVER.pid);
    vi.advanceTimersByTime(250);
    // The check runs once; stopping the sandbox later is sandbox:down's to handle.
    stackUp = false;
    vi.advanceTimersByTime(1000);

    expect(signals).toEqual([]);
    expect(listening).toEqual([PROD_SERVER.pid]);
    expect(error).not.toHaveBeenCalled();

    server.emit("exit", 143);
    expect(exit).toHaveBeenCalledWith(0);
  });
});
