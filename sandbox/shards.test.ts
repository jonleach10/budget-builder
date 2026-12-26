import { readdirSync } from "node:fs";
import type { JSONReport, JSONReportSuite, JSONReportTest } from "@playwright/test/reporter";
import { describe, expect, it } from "vitest";
import { filesIn, IN_EVERY_SHARD, problemsIn, SHARDS, specsIn } from "./shards.ts";

type Outcome = { status: string; results: { status: string }[] };

const PASSED: Outcome = { status: "expected", results: [{ status: "passed" }] };
const SKIPPED: Outcome = { status: "skipped", results: [{ status: "skipped" }] };
/** What Playwright gives the tests behind a failure in a file that runs in order. */
const NOT_RUN: Outcome = { status: "skipped", results: [] };
const FAILED: Outcome = { status: "unexpected", results: [{ status: "failed" }] };
const PASSED_ON_RETRY: Outcome = {
  status: "flaky",
  results: [{ status: "failed" }, { status: "passed" }],
};

function suite(file: string, outcomes: readonly Outcome[]): JSONReportSuite {
  const specs = outcomes.map((outcome, index) => ({
    title: `test ${index + 1}`,
    file,
    tests: [outcome as JSONReportTest],
  }));
  // Half sit in a describe block, as the tests at each width do.
  const half = Math.ceil(specs.length / 2);
  return {
    title: file,
    file,
    specs: specs.slice(0, half),
    suites: [{ title: "on a phone", file, specs: specs.slice(half) }],
  } as JSONReportSuite;
}

function report(ran: Record<string, readonly Outcome[]>): JSONReport {
  return {
    suites: Object.entries(ran).map(([file, outcomes]) => suite(file, outcomes)),
    errors: [],
  } as unknown as JSONReport;
}

describe("the shard list", () => {
  it("has every flow file, each in one place", () => {
    const listed = [IN_EVERY_SHARD, ...Object.values(SHARDS)].flatMap(specsIn);
    const written = readdirSync(new URL("flows", import.meta.url))
      .filter((name) => name.endsWith(".spec.ts"))
      .map((name) => `flows/${name}`);

    expect(listed.sort()).toEqual(written.sort());
  });

  it("gives every shard the sign-ins and the check of which build is served", () => {
    for (const shard of Object.keys(SHARDS)) {
      expect(filesIn(shard)).toMatchObject(IN_EVERY_SHARD);
      expect(specsIn(filesIn(shard))).toContain("flows/serverMode.spec.ts");
      expect(specsIn(filesIn(shard))).not.toContain("signIn.setup.ts");
    }
  });

  it.each(["", "Saves", "toString"])("refuses %j, which isn't a shard", (name) => {
    expect(() => filesIn(name)).toThrow(/^Refused: a shard is one of /);
  });
});

describe("problemsIn", () => {
  const FILES = {
    "signIn.setup.ts": { tests: 2 },
    "flows/one.spec.ts": { tests: 1 },
    "flows/three.spec.ts": { tests: 3 },
    "flows/builtOnly.spec.ts": { tests: 2, skips: { development: 1 } },
  };
  const ALL_PASSED = {
    "signIn.setup.ts": [PASSED, PASSED],
    "flows/one.spec.ts": [PASSED],
    "flows/three.spec.ts": [PASSED, PASSED, PASSED],
    "flows/builtOnly.spec.ts": [PASSED, SKIPPED],
  };
  /** The problems when every other file ran as it should. */
  const problems = (changed: Record<string, readonly Outcome[]>) =>
    problemsIn(report({ ...ALL_PASSED, ...changed }), FILES, "development");

  it("finds none when every test on the list ran and passed", () => {
    expect(problems({})).toEqual([]);
  });

  it("finds a file that didn't run at all", () => {
    expect(problems({ "flows/one.spec.ts": [] })).toEqual([
      "flows/one.spec.ts: 0 tests, and sandbox/shards.ts lists 1.",
    ]);
  });

  it("finds a run with nothing in it", () => {
    expect(problemsIn(report({}), FILES, "development").length).toBeGreaterThanOrEqual(4);
  });

  it("finds a sign-in that didn't run", () => {
    expect(problems({ "signIn.setup.ts": [PASSED] })).toEqual([
      "signIn.setup.ts: 1 tests, and sandbox/shards.ts lists 2.",
    ]);
  });

  it("finds a test that was removed, and one that was added without the list", () => {
    expect(problems({ "flows/three.spec.ts": [PASSED, PASSED] })).toEqual([
      "flows/three.spec.ts: 2 tests, and sandbox/shards.ts lists 3.",
    ]);
    expect(problems({ "flows/three.spec.ts": [PASSED, PASSED, PASSED, PASSED] })).toEqual([
      "flows/three.spec.ts: 4 tests, and sandbox/shards.ts lists 3.",
    ]);
  });

  it.each([
    ["skipped itself", SKIPPED],
    ["never ran", NOT_RUN],
  ])("finds a test that %s", (_name, outcome) => {
    expect(problems({ "flows/one.spec.ts": [outcome] })).toEqual([
      'flows/one.spec.ts: 1 tests didn\'t run, and 0 may skip. "test 1"',
    ]);
  });

  it.each([
    ["failed", FAILED],
    ["passed only on a retry", PASSED_ON_RETRY],
  ])("finds a test that %s", (_name, outcome) => {
    expect(problems({ "flows/one.spec.ts": [outcome] })).toEqual([
      'flows/one.spec.ts: "test 1" didn\'t pass at the first try.',
    ]);
  });

  it("lets a listed test skip only in the mode it's listed for", () => {
    expect(problemsIn(report(ALL_PASSED), FILES, "production")).toEqual([
      'flows/builtOnly.spec.ts: 1 tests didn\'t run, and 0 may skip. "test 2"',
    ]);
    expect(problems({ "flows/builtOnly.spec.ts": [PASSED, PASSED] })).toEqual([
      "flows/builtOnly.spec.ts: 0 tests didn't run, and 1 may skip.",
    ]);
  });

  it("finds a file that isn't on the list", () => {
    expect(problems({ "flows/other.spec.ts": [PASSED] })).toEqual([
      "flows/other.spec.ts: it ran, and isn't on this shard's list.",
    ]);
  });

  // ci.yml opens every screen once before a shard runs. sandbox:shard deletes
  // that step's report, and it wouldn't pass for any shard's own if it stayed.
  it.each(Object.keys(SHARDS))("finds that a run of the screens alone isn't the %s shard", (shard) => {
    const screens = report({
      "signIn.setup.ts": [PASSED, PASSED],
      "flows/screens.spec.ts": Array<Outcome>(22).fill(PASSED),
    });
    expect(problemsIn(screens, filesIn(shard), "development")).toContain(
      "flows/serverMode.spec.ts: 0 tests, and sandbox/shards.ts lists 1.",
    );
  });

  it("passes on an error outside any test", () => {
    const broken = { ...report(ALL_PASSED), errors: [{ message: "No tests found" }] };
    expect(problemsIn(broken, FILES, "development")).toEqual(["Playwright: No tests found"]);
  });
});
