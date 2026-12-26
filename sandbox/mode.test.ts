import { describe, expect, it } from "vitest";
import {
  assertCanServe,
  assertServerMode,
  developmentPidsFrom,
  isProductionServer,
  listenerPidsFrom,
  listenerPidsFromSs,
  serverModeFrom,
} from "./mode.ts";

describe("serverModeFrom", () => {
  it("is development when nothing asks for production", () => {
    expect(serverModeFrom([])).toBe("development");
    expect(serverModeFrom(["--phone", "--full", undefined])).toBe("development");
  });

  it("is production when asked with --prod", () => {
    expect(serverModeFrom(["--phone", "--prod"])).toBe("production");
  });
});

describe("assertServerMode", () => {
  it("accepts development when no production server runs", () => {
    expect(() => assertServerMode("development", false)).not.toThrow();
  });

  it("accepts production when the production server runs", () => {
    expect(() => assertServerMode("production", true)).not.toThrow();
  });

  it("refuses production when no production server runs", () => {
    expect(() => assertServerMode("production", false)).toThrow(
      /sandbox:prod/,
    );
  });

  it("refuses development while the production server holds the port", () => {
    expect(() => assertServerMode("development", true)).toThrow(/--prod/);
  });
});

// sandbox:prod checks again once the build ends, because sandbox:down or
// another server can come in during the build.
describe("assertCanServe", () => {
  it("lets the server start when the sandbox runs and the port is free", () => {
    expect(() => assertCanServe({ sandboxRunning: true, portInUse: false })).not.toThrow();
  });

  it("refuses when the sandbox stopped during the build", () => {
    expect(() => assertCanServe({ sandboxRunning: false, portInUse: false })).toThrow(
      "Refused: the sandbox stopped during the build, so the server didn't start. Start it with npm run sandbox:up.",
    );
  });

  it("refuses when a server took the port during the build", () => {
    expect(() => assertCanServe({ sandboxRunning: true, portInUse: true })).toThrow(
      "Refused: port 3100 was taken during the build, so the server didn't start. Stop the server on it with Control-C in its terminal first.",
    );
  });

  // The stopped sandbox is the cause to fix first, whatever holds the port.
  it("names the stopped sandbox when both are true", () => {
    expect(() => assertCanServe({ sandboxRunning: false, portInUse: true })).toThrow(
      /the sandbox stopped/,
    );
  });
});

// Output as `lsof -t` prints it: one process ID a line, or nothing.
describe("listenerPidsFrom", () => {
  it("reads the process listening on the port", () => {
    expect(listenerPidsFrom("48213\n")).toEqual([48213]);
  });

  it("reads each process when more than one listens", () => {
    expect(listenerPidsFrom("48213\n48990\n")).toEqual([48213, 48990]);
  });

  it("finds none when nothing listens", () => {
    expect(listenerPidsFrom("")).toEqual([]);
  });

  // A stop signals the ID's whole process group, and 0 or 1 would be this
  // process's own group or every process.
  it.each([
    ["text that isn't a number", "next-server"],
    ["zero", "0"],
    ["the first process", "1"],
    ["a negative number", "-48213"],
    ["a fraction", "482.13"],
  ])("skips %s", (_name, line) => {
    expect(listenerPidsFrom(`${line}\n48213\n`)).toEqual([48213]);
  });
});

// Lines as `ss -Hltnp` prints them. Linux cuts a process's name to 15 characters.
describe("listenerPidsFromSs", () => {
  const line = (users: string) => `LISTEN 0      511        127.0.0.1:3100      0.0.0.0:*    ${users}\n`;

  it("reads the app's server, whose name is cut inside its bracket", () => {
    expect(listenerPidsFromSs(line('users:(("next-server (v1",pid=9225,fd=21))'))).toEqual([9225]);
  });

  it("reads each process once", () => {
    const users = 'users:(("node",pid=48213,fd=21),("node",pid=48213,fd=22),("node",pid=48990,fd=21))';
    expect(listenerPidsFromSs(line(users))).toEqual([48213, 48990]);
  });

  it("finds none when nothing listens, or when it's another user's", () => {
    expect(listenerPidsFromSs("")).toEqual([]);
    expect(listenerPidsFromSs(line(""))).toEqual([]);
  });
});

// Lines as `ps -o pid=,ppid=,command=` prints them, for the process listening
// on the port and for its parent. `next dev` forks the worker that listens.
describe("developmentPidsFrom", () => {
  const devParent =
    "11746 11703 /usr/local/bin/node /repo/node_modules/.bin/next dev -H 127.0.0.1 -p 3100";
  const devWorker = "11759 11746 next-server (v16.4.6)";

  it("finds next dev and its worker when the worker listens", () => {
    expect(developmentPidsFrom(devWorker, devParent)).toEqual([11746, 11759]);
  });

  it("finds next dev when it listens itself", () => {
    expect(developmentPidsFrom(devParent, "11703 11690 npm exec next dev -H 127.0.0.1 -p 3100")).toEqual([
      11746,
    ]);
  });

  it("finds next dev when the dev server's binary path is used", () => {
    const parent = "11746 11703 node /repo/node_modules/next/dist/bin/next dev -H 127.0.0.1 -p 3100";
    expect(developmentPidsFrom(devWorker, parent)).toEqual([11746, 11759]);
  });

  it.each([
    ["a process that has ended", "", devParent],
    // sandbox:prod's server is started by the sandbox's own command, not next dev.
    [
      "the production server",
      "95243 95240 next-server (v16.4.6)",
      "95240 95230 node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON sandbox/cli.ts prod",
    ],
    ["a worker whose parent has ended", devWorker, ""],
    ["a worker under another parent", devWorker, "11746 11703 /usr/bin/ssh-agent -l"],
    // The parent line has to be the listener's own parent.
    ["a parent line for another process", devWorker, devParent.replace("11746", "22222")],
    ["a reused ID", "48213 1 /usr/bin/ssh-agent -l", devParent],
    ["a line with no IDs", "next-server (v16.4.6)", devParent],
    ["the first process", "1 0 /sbin/launchd", ""],
  ])("finds nothing for %s", (_name, listener, parent) => {
    expect(developmentPidsFrom(listener, parent)).toEqual([]);
  });
});

// Lines as `ps -o pid=,pgid=,command=` prints them. sandbox:prod starts the
// server in a process group of its own, so its ID and group ID match.
describe("isProductionServer", () => {
  it.each([
    ["once it's serving", "95243 95243 next-server (v16.4.5)"],
    [
      "while it starts",
      "95243 95243 /usr/local/bin/node /repo/node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3100",
    ],
    ["with ps padding the ID", "  952   952 next-server (v16.4.5)"],
  ])("recognizes the production server %s", (_name, line) => {
    expect(isProductionServer(line)).toBe(true);
  });

  it.each([
    ["a process that has ended", ""],
    ["a reused ID", "48213 48213 /usr/bin/ssh-agent -l"],
    [
      "the development server",
      "65246 65233 /usr/local/bin/node /repo/node_modules/.bin/next dev -H 127.0.0.1 -p 3100",
    ],
    // `next dev` forks a worker that Next titles the same as a built server.
    ["the development server's worker", "65247 65233 next-server (v16.4.3)"],
    ["a title with no IDs", "next-server (v16.4.5)"],
  ])("doesn't take %s for it", (_name, line) => {
    expect(isProductionServer(line)).toBe(false);
  });
});
