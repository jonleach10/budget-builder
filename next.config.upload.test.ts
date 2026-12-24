import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { NextConfig } from "next";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * What the real config in next.config.mjs makes a build do. The step `next build`
 * runs once it has compiled runs here with @sentry/nextjs's own uploader. Its
 * Sentry is a server on this machine that refuses everything, and the build
 * folder is a small copy.
 */

const COMMIT = "a1b2c3d4e5f60718293a4b5c6d7e8f9001122334";
const DEBUG_ID = "6f1c2d3e-4a5b-4c6d-8e7f-90a1b2c3d4e5";
const SCRIPT = "static/chunks/a.js";

let distDir: string;
let sentry: Server;
let sentryUrl: string;
let asked: string[];
let warn: ReturnType<typeof vi.spyOn>;
const argv = process.argv;

function write(file: string, text: string): void {
  mkdirSync(dirname(join(distDir, file)), { recursive: true });
  writeFileSync(join(distDir, file), text);
}

/** A script and its source map, as Next leaves them in the build folder. */
function writeScript(file: string): void {
  const map = { version: 3, sources: ["a.ts"], sourcesContent: ["let a"], names: [], mappings: "AAAA", debugId: DEBUG_ID };
  write(file, `let a;\n//# debugId=${DEBUG_ID}\n//# sourceMappingURL=${file.split("/").at(-1)}.map`);
  write(`${file}.map`, JSON.stringify(map));
}

/** Made up here, in the form Sentry gives one, since a whole one looks like a leak. */
function madeUpToken(): string {
  const claims = { iat: 1, url: sentryUrl, region_url: sentryUrl, org: "made-up-org" };
  return ["sntrys", Buffer.from(JSON.stringify(claims)).toString("base64"), "madeup"].join("_");
}

/** The config, made afresh with these settings, as a build has them. */
async function configWith(settings: Record<string, string | undefined>): Promise<NextConfig> {
  for (const [name, value] of Object.entries(settings)) vi.stubEnv(name, value);
  vi.resetModules();
  // @ts-expect-error -- The config is plain JavaScript, with no types to import.
  return ((await import("./next.config.mjs")) as { default: NextConfig }).default;
}

/** Runs the step with these settings, as the build on Vercel has them. */
async function afterCompile(settings: Record<string, string | undefined>): Promise<void> {
  const config = await configWith(settings);
  await config.compiler?.runAfterProductionCompile?.({ distDir, projectDir: process.cwd() });
}

beforeEach(async () => {
  distDir = mkdtempSync(join(tmpdir(), "budget-builder-build-"));
  writeScript(SCRIPT);
  writeScript("server/chunks/b.js");

  asked = [];
  sentry = createServer((request, response) => {
    let body = "";
    request.setEncoding("latin1").on("data", (chunk) => (body += chunk));
    request.on("end", () => {
      asked.push(`${request.method} ${request.url} ${body}`);
      response.writeHead(403, { "content-type": "application/json" }).end('{"detail":"refused"}');
    });
  });
  await new Promise<void>((resolve) => sentry.listen(0, "127.0.0.1", resolve));
  sentryUrl = `http://127.0.0.1:${(sentry.address() as AddressInfo).port}`;
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.stubEnv("TURBOPACK", "1");
  // The config sets the first and the plugin the second, so both are put back.
  vi.stubEnv("SENTRY_CLI_NO_TELEMETRY", undefined);
  vi.stubEnv("SENTRY_PIPELINE", undefined);
});

afterEach(() => {
  process.argv = argv;
  sentry.closeAllConnections();
  sentry.close();
  rmSync(distDir, { recursive: true });
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("the source map step of a build", () => {
  it("without a token, asks Sentry nothing and leaves no source map to serve", async () => {
    await afterCompile({ SENTRY_AUTH_TOKEN: undefined, SENTRY_URL: sentryUrl });

    expect(asked).toEqual([]);
    expect(existsSync(join(distDir, `${SCRIPT}.map`))).toBe(false);
    expect(readFileSync(join(distDir, SCRIPT), "utf8")).not.toContain("sourceMappingURL");
    expect(warn).not.toHaveBeenCalled();
  });

  it("carries on when Sentry refuses the upload, and says so without the error", async () => {
    const vercel = {
      VERCEL: "1",
      VERCEL_ENV: "production",
      VERCEL_URL: "made-up-deploy.example.com",
      VERCEL_GIT_REPO_OWNER: "made-up-owner",
      VERCEL_GIT_REPO_SLUG: "made-up-repo",
    };
    await afterCompile({
      ...vercel,
      VERCEL_GIT_COMMIT_SHA: COMMIT,
      SENTRY_AUTH_TOKEN: madeUpToken(),
      SENTRY_PROJECT: "made-up-project",
      SENTRY_URL: sentryUrl,
    });

    expect(asked.length).toBeGreaterThan(0);
    expect(warn.mock.calls).toEqual([["Source maps weren't uploaded to Sentry. The build continues."]]);
    expect(existsSync(join(distDir, `${SCRIPT}.map`))).toBe(false);
    // Only the upload: no commits, no deploy and none of what Vercel knows.
    expect(asked.filter((request) => /commits|deploys|\/releases\//.test(request))).toEqual([]);
    for (const value of Object.values(vercel).slice(2)) expect(asked.join("\n")).not.toContain(value);
  });

  it("sends no commits when Vercel gives no commit code either", async () => {
    await afterCompile({
      VERCEL_GIT_COMMIT_SHA: undefined,
      SENTRY_AUTH_TOKEN: madeUpToken(),
      SENTRY_PROJECT: "made-up-project",
      SENTRY_URL: sentryUrl,
    });

    expect(asked.length).toBeGreaterThan(0);
    expect(asked.filter((request) => /commits|deploys|\/releases\//.test(request))).toEqual([]);
  });

  it("turns off the uploader's reports of its own use", async () => {
    await afterCompile({ SENTRY_AUTH_TOKEN: undefined });

    expect(process.env.SENTRY_CLI_NO_TELEMETRY).toBe("1");
  });
});

describe("the config on Vercel", () => {
  it("adds no route and no rewrite that relays reports to Sentry", async () => {
    // The plugin writes the route into the working folder, so that's a copy.
    const project = join(distDir, "project");
    mkdirSync(join(project, "app"), { recursive: true });
    writeFileSync(join(project, "instrumentation.ts"), "");
    vi.spyOn(process, "cwd").mockReturnValue(project);
    // Stops here if that didn't hold, before anything can write to the repo.
    expect(process.cwd()).toBe(project);
    process.argv = [argv[0], "next", "build"];

    const config = await configWith({ VERCEL: "1", VERCEL_ENV: "production", SENTRY_AUTH_TOKEN: undefined });

    expect(readdirSync(join(project, "app"))).toEqual([]);
    expect(config.rewrites).toBeUndefined();
  });
});
