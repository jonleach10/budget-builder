import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  assertLocalSupabase,
  assertLoopbackPorts,
  assertNoEnvLocal,
  assertOnlyKnownProbes,
  assertSandboxApp,
  PROBE_SEARCH,
} from "./guard.ts";

describe("assertLocalSupabase", () => {
  it.each(["http://127.0.0.1:54321", "http://localhost:54321"])(
    "accepts %s",
    (url) => {
      expect(() => assertLocalSupabase(url)).not.toThrow();
    },
  );

  it.each([
    ["a hosted project", "https://abcdefghijklmnop.supabase.co"],
    ["a host that starts like loopback", "http://127.0.0.1.example.com:54321"],
    ["a host that starts like localhost", "http://localhost.example.com:54321"],
    ["loopback as a login name", "http://127.0.0.1@example.com:54321"],
    ["another address on this network", "http://192.168.3.90:54321"],
    ["every address", "http://0.0.0.0:54321"],
    ["a port the sandbox doesn't use", "http://127.0.0.1:443"],
    ["text that isn't a URL", "127.0.0.1"],
    ["no value", undefined],
    ["a blank value", ""],
  ])("refuses %s", (_name, url) => {
    expect(() => assertLocalSupabase(url)).toThrow(/local Supabase/);
  });
});

describe("assertSandboxApp", () => {
  it.each(["http://127.0.0.1:3100", "http://127.0.0.1:3100/budget?view=us"])(
    "accepts %s",
    (url) => {
      expect(() => assertSandboxApp(url)).not.toThrow();
    },
  );

  it.each([
    ["a hosted address", "https://budget-builder.example.com"],
    ["the port that shows real rows", "http://127.0.0.1:3000"],
    ["no port", "http://127.0.0.1"],
    ["a name for this machine", "http://localhost:3100"],
    ["https", "https://127.0.0.1:3100"],
    ["a host that starts like loopback", "http://127.0.0.1.example.com:3100"],
    ["loopback as a login name", "http://127.0.0.1:3100@example.com"],
    ["a login name on the right address", "http://someone@127.0.0.1:3100"],
    ["another address on this network", "http://192.168.3.90:3100"],
    ["every address", "http://0.0.0.0:3100"],
    ["text that isn't a URL", "127.0.0.1:3100"],
    ["no value", undefined],
    ["a blank value", ""],
  ])("refuses %s", (_name, url) => {
    expect(() => assertSandboxApp(url)).toThrow(/sandbox's app/);
  });
});

describe("the launch check's probes", () => {
  const mine = "sandbox/flows/launch-probe-bugs-a.spec.ts";

  /** Real git, with this repo's own ignore file, in a folder made for the test. */
  function gitIn(files: readonly string[], ...args: string[]): string[] {
    const folder = mkdtempSync(join(tmpdir(), "launch-probe-search-"));
    try {
      execFileSync("git", ["init", "--quiet"], { cwd: folder });
      copyFileSync(".gitignore", join(folder, ".gitignore"));
      for (const file of files) {
        mkdirSync(dirname(join(folder, file)), { recursive: true });
        writeFileSync(join(folder, file), "");
      }
      return execFileSync("git", args, { cwd: folder, encoding: "utf8" }).split("\n").filter(Boolean);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  }

  const files = [
    mine,
    "launch-probe-root.js",
    "app/launch-probe-screen/page.tsx",
    "app/launch-probe-screen/deeper/data.csv",
    "probe-debugging.js",
    "sandbox/.results/flows-launch-probe-bugs-a/error.md",
  ];

  it("are found by name, and inside a folder with the name, and nothing else is", () => {
    expect(gitIn(files, ...PROBE_SEARCH).sort()).toEqual([
      "app/launch-probe-screen/deeper/data.csv",
      "app/launch-probe-screen/page.tsx",
      "launch-probe-root.js",
      mine,
    ]);
  });

  it("are ignored by git, and a debugging probe isn't", () => {
    expect(gitIn(files, "status", "--porcelain", "--untracked-files=all")).toEqual(["?? .gitignore", "?? probe-debugging.js"]);
  });

  it("may be left by the run itself, if each one is named", () => {
    expect(() => assertOnlyKnownProbes([], [])).not.toThrow();
    expect(() => assertOnlyKnownProbes([mine], [mine])).not.toThrow();
    // Someone has deleted it since.
    expect(() => assertOnlyKnownProbes([], [mine])).not.toThrow();
  });

  it.each([
    ["none was named", [mine], []],
    ["another one was named", [mine], ["sandbox/flows/launch-probe-bugs-b.spec.ts"]],
    ["one of two was named", [mine, "sandbox/flows/launch-probe-x.spec.ts"], ["sandbox/flows/launch-probe-x.spec.ts"]],
  ])("are refused when %s", (_name, found, named) => {
    expect(() => assertOnlyKnownProbes(found, named)).toThrow(mine);
  });

  it.each([
    "app/launch-probe-screen/page.tsx",
    "launch-probe-root.js",
    "sandbox/launch-probe-seed.ts",
    "sandbox/flows/launch-probe-data.ts",
    "sandbox/flows/launch-probe-x/a.spec.ts",
  ])("are refused at %s even when named, because a build or a flow could take it in", (path) => {
    expect(() => assertOnlyKnownProbes([path], [path])).toThrow(path);
  });
});

describe("assertNoEnvLocal", () => {
  it("accepts a folder with no .env.local", () => {
    expect(() => assertNoEnvLocal(["package.json", ".env.example"])).not.toThrow();
  });

  it("refuses a folder with .env.local, because it points at hosted", () => {
    expect(() => assertNoEnvLocal(["package.json", ".env.local"])).toThrow(
      /\.env\.local/,
    );
  });
});

describe("assertLoopbackPorts", () => {
  const onLoopback = [
    "3000/tcp",
    "8001/tcp, 8088/tcp, 127.0.0.1:54321->8000/tcp",
    "127.0.0.1:54322->5432/tcp",
  ].join("\n");

  it("accepts both ports on loopback only", () => {
    expect(() => assertLoopbackPorts(onLoopback)).not.toThrow();
  });

  it("refuses a port open on every address", () => {
    const open = onLoopback.replace(
      "127.0.0.1:54322->5432/tcp",
      "0.0.0.0:54322->5432/tcp, [::]:54322->5432/tcp",
    );

    expect(() => assertLoopbackPorts(open)).toThrow(/54322/);
  });

  it("refuses a port open on IPv6 alone", () => {
    const open = `${onLoopback}, [::]:54322->5432/tcp`;

    expect(() => assertLoopbackPorts(open)).toThrow(/54322/);
  });

  it("refuses when a port isn't published at all", () => {
    expect(() => assertLoopbackPorts("127.0.0.1:54321->8000/tcp")).toThrow(
      /54322/,
    );
  });
});
