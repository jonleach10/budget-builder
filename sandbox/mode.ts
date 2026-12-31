/**
 * Which build the sandbox serves on its port. Development is the default, and
 * production is only ever asked for with --prod.
 */

export type ServerMode = "development" | "production";

export function serverModeFrom(
  flags: readonly (string | undefined)[],
): ServerMode {
  return flags.includes("--prod") ? "production" : "development";
}

/**
 * The processes `lsof -t` found listening on the sandbox's port. Each is a
 * whole number above 1, because a stop signals its process group.
 */
export function listenerPidsFrom(lsofOutput: string): number[] {
  return lsofOutput
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => /^\d+$/.test(line))
    .map(Number)
    .filter((pid) => pid > 1);
}

/** The same, from `ss -p` on Linux, which names each process as `("node",pid=48213,fd=21)`. */
export function listenerPidsFromSs(ssOutput: string): number[] {
  const pids = [...ssOutput.matchAll(/,pid=(\d+),fd=\d+\)/g)].map(([, pid]) => pid);
  return listenerPidsFrom([...new Set(pids)].join("\n"));
}

/**
 * Whether a `ps -o pid=,pgid=,command=` line shows Next serving a build, as
 * sandbox:prod starts it. Next titles both a built server and the dev server's
 * worker next-server, so the title alone can't tell them apart. sandbox:prod
 * starts the server in a process group of its own, and the dev worker is in
 * `next dev`'s group, so the IDs can. A stop checks this before it signals.
 */
export function isProductionServer(psLine: string): boolean {
  const match = /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(psLine);
  if (match === null) return false;

  const [, pid, groupId, command] = match;
  const isNext = /^next-server\b/.test(command) || /\/next start\b/.test(command);
  return isNext && pid === groupId;
}

/** A `next dev` command line, run through npx's link or Next's own binary. */
const NEXT_DEV = /\/next(?:\/dist\/bin\/next)? dev\b/;

function processFrom(psLine: string) {
  const match = /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(psLine);
  if (match === null) return null;

  const [, pid, parentPid, command] = match;
  return { pid: Number(pid), parentPid: Number(parentPid), command };
}

/**
 * The development server's processes, from `ps -o pid=,ppid=,command=` lines
 * for a process listening on the sandbox's port and for its parent. `next dev`
 * forks the worker that listens, so a stop signals both. They share the group
 * of the terminal that started them, so a stop signals each ID, never the group.
 */
export function developmentPidsFrom(listenerLine: string, parentLine: string): number[] {
  const listener = processFrom(listenerLine);
  if (listener === null || listener.pid <= 1) return [];
  if (NEXT_DEV.test(listener.command)) return [listener.pid];

  const parent = processFrom(parentLine);
  const isDevWorker =
    /^next-server\b/.test(listener.command) &&
    parent !== null &&
    parent.pid === listener.parentPid &&
    parent.pid > 1 &&
    NEXT_DEV.test(parent.command);
  return isDevWorker ? [parent.pid, listener.pid] : [];
}

/**
 * Whether sandbox:prod can start its server once the build ends. sandbox:down,
 * or another server, can come in during the build, and the server would then
 * be left running with nothing behind it.
 */
export function assertCanServe(state: { sandboxRunning: boolean; portInUse: boolean }): void {
  if (!state.sandboxRunning) {
    throw new Error(
      "Refused: the sandbox stopped during the build, so the server didn't start. Start it with npm run sandbox:up.",
    );
  }

  if (state.portInUse) {
    throw new Error(
      "Refused: port 3100 was taken during the build, so the server didn't start. Stop the server on it with Control-C in its terminal first.",
    );
  }
}

/**
 * Flows and screenshots run against whatever holds the port, so each checks
 * first that it's the build that was asked for.
 */
export function assertServerMode(
  requested: ServerMode,
  productionRunning: boolean,
): void {
  if (requested === "production" && !productionRunning) {
    throw new Error(
      "Refused: production mode isn't running. Start it with npm run sandbox:prod.",
    );
  }

  if (requested === "development" && productionRunning) {
    throw new Error(
      "Refused: production mode holds the port. Add --prod, or stop it with Control-C in its terminal.",
    );
  }
}
