import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SHARDS } from "./shards.ts";

/**
 * What .github/workflows/ci.yml has to keep, read as text. Each of these could
 * be lost in an edit that still leaves GitHub's check green.
 */

const WORKFLOW = readFileSync(".github/workflows/ci.yml", "utf8");

/** One job's lines, without its comments. */
function job(name: string): string {
  const [, body = ""] = WORKFLOW.split(new RegExp(`^  ${name}:$`, "m"));
  return body.split(/^ {2}[\w-]+:$/m)[0].replace(/^\s*#.*$/gm, "");
}

/** A list in the flows job's matrix, such as `mode: [development, production]`. */
function matrix(name: string): string[] {
  const list = new RegExp(`^ +${name}: \\[(.*)\\]$`, "m").exec(job("flows"))?.[1] ?? "";
  return list.split(", ");
}

function setting(name: string): string | undefined {
  return new RegExp(`^ +${name}: (\\S+)$`, "m").exec(job("flows"))?.[1];
}

describe("the flows job", () => {
  it("runs every shard, in both modes", () => {
    expect(matrix("shard").sort()).toEqual(Object.keys(SHARDS).sort());
    expect(matrix("mode").sort()).toEqual(["development", "production"]);
    expect(job("flows")).toContain("npm run sandbox:shard -- ${{ matrix.shard }} ${{ matrix.mode }}");
    // An exclude would drop a shard with both lists still whole.
    expect(job("flows")).not.toContain("exclude:");
  });

  it("downloads the browser build the locked Playwright looks for", () => {
    const { browsers } = JSON.parse(
      readFileSync("node_modules/playwright-core/browsers.json", "utf8"),
    ) as { browsers: { name: string; revision: string }[] };

    // When this fails after an update, set both WEBKIT_ values in ci.yml: the
    // revision, and the SHA-256 of the new download.
    expect(setting("WEBKIT_REVISION")).toBe(
      browsers.find(({ name }) => name === "webkit")?.revision,
    );
    expect(setting("WEBKIT_SHA256")).toMatch(/^[0-9a-f]{64}$/);
  });

  it("checks the Supabase version the sandbox runs", () => {
    const version = /"supabase@([\d.]+)"/.exec(readFileSync("sandbox/cli.ts", "utf8"))?.[1];

    // When this fails after an update, set the three SUPABASE_ values in ci.yml,
    // and the images in .github/sandbox-images.txt.
    expect(setting("SUPABASE_VERSION")).toBe(version);
  });

  it("names every image with a checksum", () => {
    const lines = readFileSync(".github/sandbox-images.txt", "utf8").trimEnd().split("\n");
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) expect(line).toMatch(/^\S+:[\w.-]+ sha256:[0-9a-f]{64}$/);
  });
});

describe("the required check", () => {
  it("keeps the name the ruleset asks for, on one job", () => {
    expect(WORKFLOW.match(/^ +name: Lint, typecheck, test, build$/gm)).toHaveLength(1);
    expect(job("verify")).toContain("name: Lint, typecheck, test, build");
  });

  it("runs whatever happened before it, and passes only if every job did", () => {
    const verify = job("verify");
    expect(verify).toContain("needs: [checks, flows]");
    // GitHub counts a skipped check as passed, so this one must never skip.
    expect(verify).toContain("if: ${{ always() }}");
    expect(verify).toContain("CHECKS: ${{ needs.checks.result }}");
    expect(verify).toContain("FLOWS: ${{ needs.flows.result }}");
    expect(verify).toContain('test "$CHECKS" = success');
    expect(verify).toContain('test "$FLOWS" = success');
  });
});

describe("every job", () => {
  it("fails when a step does", () => {
    expect(WORKFLOW).not.toContain("continue-on-error");
  });

  it("gives a stranger's pull request nothing to take or change", () => {
    expect(WORKFLOW).not.toContain("pull_request_target");
    expect(WORKFLOW).not.toMatch(/\$\{\{[^}]*secrets/);
    expect(WORKFLOW).not.toMatch(/: write$/m);
    expect(WORKFLOW).toMatch(/^permissions:\n {2}contents: read$/m);
  });

  it("uses each action at one commit", () => {
    const actions = [...WORKFLOW.matchAll(/uses: (.*)$/gm)].map(([, action]) => action);
    expect(actions.length).toBeGreaterThan(0);
    for (const action of actions) expect(action).toMatch(/^[\w/-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+$/);
  });
});
