import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { APP_URL } from "./guard.ts";

/**
 * Runs .claude/workflows/launch-check.js with made-up agents. Claude Code runs
 * the file as the body of an async function, with `agent`, `args` and `log`
 * given to it, so this does the same. No real agent, server or sandbox starts.
 */

const SCRIPT = readFileSync(new URL("../.claude/workflows/launch-check.js", import.meta.url), "utf8");
const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor as new (
  ...parts: string[]
) => (...given: unknown[]) => Promise<unknown>;

const LINES = ["features", "bugs", "security", "performance"];
const COMMIT = "0123456789abcdef0123456789abcdef01234567";
const GUARD = { result: "passed", app: APP_URL, commit: COMMIT };
const ARGS = { guard: GUARD, shots: "/made-up/shots" };

type Schema = {
  type?: string;
  properties?: Record<string, Schema>;
  required?: string[];
  items?: Schema;
};
type Call = { prompt: string; label: string; phase: string; schema: Schema };
type Finding = { title: string; rule: string; severity: string; proof?: string };
type LineResult = {
  line: string;
  finished: boolean;
  kept: Finding[];
  dropped: { title: string; why: string }[];
  unverified: Finding[];
  covered: string[];
  notCovered: { what: string; why: string }[];
  probes: string[];
  probesLeft: string[];
};
type Report = { commit: string; dryRun: boolean; lines: LineResult[] };

const FOUND = { guardPassed: true, findings: [], covered: ["a flow"], notCovered: [], probes: [] };
const CHECKED = { guardPassed: true, coverageHolds: true, verdicts: [], probes: [], probesLeft: [] };

function finding(title: string, rule = "other", severity = "low"): Finding {
  return { title, rule, severity };
}

function verdict(index: number, changes: object = {}) {
  return { finding: index, reproduced: true, proof: "seen again", severity: "low", why: "", ...changes };
}

/** The clean answer for a call, unless a test gives its own by the call's label. */
type Answers = Record<string, object | null | (() => never)>;

/** Runs the workflow, and keeps every agent it asked for and how many ran at once. */
async function launchCheck(args: unknown, answers: Answers = {}) {
  const calls: Call[] = [];
  let open = 0;
  let mostOpen = 0;

  const agent = async (prompt: string, options: Omit<Call, "prompt">) => {
    calls.push({ prompt, ...options });
    open += 1;
    mostOpen = Math.max(mostOpen, open);
    await new Promise((resolve) => setTimeout(resolve, 1));
    open -= 1;

    const { label } = options;
    const answer = label in answers ? answers[label] : label.startsWith("attack") ? FOUND : CHECKED;
    return typeof answer === "function" ? answer() : answer;
  };

  const run = new AsyncFunction("args", "agent", "log", SCRIPT.replace(/^export /, ""));
  let report: Report | undefined;
  let refusal: string | undefined;
  try {
    report = (await run(args, agent, () => {})) as Report;
  } catch (error) {
    refusal = (error as Error).message;
  }
  return { calls, mostOpen: () => mostOpen, refusal, report: report as Report };
}

async function oneLine(line: string, answers: Answers): Promise<LineResult> {
  const { report } = await launchCheck({ ...ARGS, lines: [line] }, answers);
  return report.lines[0];
}

describe("before any agent starts", () => {
  it.each([
    ["nothing passed in", undefined],
    ["no guard line", { shots: ARGS.shots }],
    ["the guard's line as text", { ...ARGS, guard: JSON.stringify(GUARD) }],
    ["a guard that failed", { ...ARGS, guard: { ...GUARD, result: "failed" } }],
    ["a hosted address", { ...ARGS, guard: { ...GUARD, app: "https://budget-builder.example.com" } }],
    ["the port that shows real rows", { ...ARGS, guard: { ...GUARD, app: "http://127.0.0.1:3000" } }],
    ["a short commit", { ...ARGS, guard: { ...GUARD, commit: "0123456" } }],
    ["no commit", { ...ARGS, guard: { result: "passed", app: APP_URL } }],
    ["a line that doesn't exist", { ...ARGS, lines: ["security", "hosted"] }],
    ["an empty list of lines", { ...ARGS, lines: [] }],
    ["a line's name on its own", { ...ARGS, lines: "security" }],
    ["no folder for pictures", { guard: GUARD }],
    ["a folder that isn't a full path", { ...ARGS, shots: "shots" }],
  ])("refuses %s", async (_name, args) => {
    const { calls, refusal } = await launchCheck(args);

    expect(refusal).toMatch(/^Refused: .* No agent was started\.$/);
    expect(calls).toEqual([]);
  });
});

describe("the agents", () => {
  it("are one attacker and then one verifier for each line, never two at once", async () => {
    const { calls, mostOpen, report } = await launchCheck(ARGS);

    expect(calls.map(({ label }) => label)).toEqual(LINES.flatMap((line) => [`attack ${line}`, `verify ${line}`]));
    expect(mostOpen()).toBe(1);
    expect(report).toMatchObject({ commit: COMMIT, dryRun: false });
    expect(report.lines.map(({ line, finished }) => [line, finished])).toEqual(LINES.map((line) => [line, true]));
  });

  it("run only the lines asked for, in the usual order", async () => {
    const security = await launchCheck({ ...ARGS, lines: ["security"] });
    expect(security.calls.map(({ label }) => label)).toEqual(["attack security", "verify security"]);

    const two = await launchCheck({ ...ARGS, lines: ["performance", "features"] });
    expect(two.report.lines.map(({ line }) => line)).toEqual(["features", "performance"]);
  });

  it("are shown under the phases the workflow declares", async () => {
    const metaText = /^export const meta = (\{[\s\S]*?\n\});/.exec(SCRIPT)?.[1];
    const meta = (await new AsyncFunction(`return ${metaText}`)()) as { name: string; phases: { title: string }[] };
    const { calls } = await launchCheck(ARGS);

    expect(meta.name).toBe("launch-check");
    expect([...new Set(calls.map(({ phase }) => phase))]).toEqual(meta.phases.map(({ title }) => title));
  });

  it("get schemas whose required fields all exist", async () => {
    const { calls } = await launchCheck(ARGS);

    const check = (schema: Schema): void => {
      const properties = schema.properties ?? {};
      expect(Object.keys(properties)).toEqual(expect.arrayContaining(schema.required ?? []));
      Object.values(properties).forEach(check);
      if (schema.items) check(schema.items);
    };
    for (const { schema } of calls) {
      expect(schema.type).toBe("object");
      check(schema);
    }
  });
});

describe("a finding", () => {
  it("is kept with the verifier's own proof and severity", async () => {
    const result = await oneLine("bugs", {
      "attack bugs": { ...FOUND, findings: [{ ...finding("A"), proof: "the attacker's" }] },
      "verify bugs": { ...CHECKED, verdicts: [verdict(0, { proof: "the verifier's", severity: "medium" })] },
    });

    expect(result.kept).toEqual([{ ...finding("A", "other", "medium"), proof: "the verifier's" }]);
  });

  it("is dropped when it wasn't reproduced, or has no proof, and is listed apart with no verdict", async () => {
    const result = await oneLine("bugs", {
      "attack bugs": { ...FOUND, findings: ["A", "B", "C", "D"].map((title) => finding(title)) },
      "verify bugs": {
        ...CHECKED,
        verdicts: [
          verdict(3),
          verdict(1, { proof: "  ", why: "nothing to show" }),
          verdict(0, { reproduced: false, why: "the page is right" }),
        ],
      },
    });

    expect(result.kept.map(({ title }) => title)).toEqual(["D"]);
    expect(result.dropped).toEqual([
      { title: "A", why: "the page is right" },
      { title: "B", why: "nothing to show" },
    ]);
    expect(result.unverified.map(({ title }) => title)).toEqual(["C"]);
  });

  it.each([
    ["cross-user-read", "high"],
    ["audit-shipped", "high"],
    ["copyleft-shipped", "high"],
    ["speed-budget", "medium"],
    ["license", "medium"],
  ])("under %s is always %s", async (rule, severity) => {
    const result = await oneLine("security", {
      "attack security": { ...FOUND, findings: [finding("A", rule)] },
      "verify security": { ...CHECKED, verdicts: [verdict(0)] },
    });

    expect(result.kept[0].severity).toBe(severity);
  });
});

describe("a line that goes wrong", () => {
  const stopped = () => {
    throw new Error("The token target was reached.");
  };

  it.each([
    ["ends without an answer", null],
    ["can't be started", stopped],
  ])("is unfinished when its attacker %s, and the next line still runs", async (_name, answer) => {
    const { calls, report } = await launchCheck(
      { ...ARGS, lines: ["features", "bugs"] },
      { "attack features": answer },
    );

    expect(calls.map(({ label }) => label)).toEqual(["attack features", "attack bugs", "verify bugs"]);
    expect(report.lines.map(({ finished }) => finished)).toEqual([false, true]);
  });

  it("keeps its findings as unverified, and its probes as left, when its verifier is lost", async () => {
    const probes = ["sandbox/flows/probe-bugs-a.spec.ts"];
    const result = await oneLine("bugs", {
      "attack bugs": { ...FOUND, findings: [finding("A")], probes },
      "verify bugs": null,
    });

    expect(result).toMatchObject({ finished: false, kept: [], dropped: [], probes, probesLeft: probes });
    expect(result.unverified.map(({ title }) => title)).toEqual(["A"]);
  });

  it.each([
    ["the attacker's guard failed", { "attack bugs": { ...FOUND, guardPassed: false } }],
    ["the verifier's guard failed", { "verify bugs": { ...CHECKED, guardPassed: false } }],
    ["what it covered didn't hold", { "verify bugs": { ...CHECKED, coverageHolds: false } }],
  ])("is unfinished when %s", async (_name, answers) => {
    expect((await oneLine("bugs", answers)).finished).toBe(false);
  });

  it("lists every probe either agent wrote, and only what's left of them", async () => {
    const result = await oneLine("bugs", {
      "attack bugs": { ...FOUND, probes: ["a"] },
      "verify bugs": { ...CHECKED, probes: ["b"], probesLeft: ["b"] },
    });

    expect(result).toMatchObject({ probes: ["a", "b"], probesLeft: ["b"] });
  });
});

describe("what the agents are told", () => {
  /** Built by tickets that hadn't merged when this was written. The texts say to look first. */
  const NOT_BUILT_YET = ["sandbox:restore"];

  const everyCall = async () => [
    ...(await launchCheck(ARGS)).calls,
    ...(await launchCheck({ ...ARGS, dryRun: true })).calls,
  ];

  it("starts with the guard, the commit and the limits, for all eight", async () => {
    for (const { prompt, label } of await everyCall()) {
      for (const limit of [
        "Run `npm run sandbox:guard` first",
        COMMIT,
        "only `http://127.0.0.1:3100`, `http://127.0.0.1:3101` and `http://127.0.0.1:54321`",
        "Never a hosted address, never port 3000, never a `.env` file",
        "Change no tracked file. Commit nothing. Write nothing to GitHub.",
        "Never use the sandbox's secret key",
        "If a row, name or address looks real, stop at once",
        "never got round",
      ]) {
        expect(prompt, label).toContain(limit);
      }
    }
  });

  it("names no address off this Mac, and no home folder", async () => {
    for (const { prompt, label } of await everyCall()) {
      for (const [address] of prompt.matchAll(/https?:\/\/[^\s`"',)]+/g)) {
        expect(address, label).toMatch(/^http:\/\/127\.0\.0\.1:(3100|3101|54321)(\/|$)/);
      }
      expect(prompt, label).not.toMatch(/\/Users\/|\/home\/|supabase\.co|vercel\.app/);
    }
  });

  it("names only commands and files that exist, apart from the ones it says to look for", async () => {
    const { scripts } = JSON.parse(readFileSync("package.json", "utf8")) as { scripts: Record<string, string> };
    for (const { prompt, label } of await everyCall()) {
      const named = [...prompt.matchAll(/npm run ([\w:]+)/g)].map(([, name]) => name);
      expect([...Object.keys(scripts), ...NOT_BUILT_YET], label).toEqual(expect.arrayContaining(named));
    }
    for (const file of [
      "bench/results/q-compare-base-scale10-to-head-scale10.md",
      "sandbox/flows/flow-list.md",
      "features/import/uploadLimit.ts",
    ]) {
      expect((await everyCall()).some(({ prompt }) => prompt.includes(file)), file).toBe(true);
      expect(existsSync(file), file).toBe(true);
    }
  });

  it("gives the verifier the same work, and the findings by number", async () => {
    const { calls } = await launchCheck(
      { ...ARGS, lines: ["bugs"] },
      { "attack bugs": { ...FOUND, findings: [finding("A made-up title")], probes: ["probe-bugs-a"] } },
    );

    const [attack, verify] = calls.map(({ prompt }) => prompt);
    expect(attack).toContain("many files at once");
    expect(verify).toContain("many files at once");
    expect(verify).toContain("Try to show that each one is wrong");
    expect(verify).toContain('"finding": 0');
    expect(verify).toContain("A made-up title");
    expect(verify).toContain("probe-bugs-a");
  });

  it("accepts the two build-only license groups there alone, and reports them in anything shipped", async () => {
    const [{ prompt }] = (await launchCheck({ ...ARGS, lines: ["security"] })).calls;

    expect(prompt).toContain("`sentry` (FSL-1.1-Apache-2.0)");
    expect(prompt).toContain(
      "`eslint-plugin-sonarjs` and `@sonarsource/analyzer-commons-configurations` (LGPL-3.0-only)",
    );
    expect(prompt).toContain("for build and check tools only");
    expect(prompt).toContain("Report either license in anything the app ships");
  });

  it("holds speed to December's numbers plus 20%, and never on a busy Mac", async () => {
    const [{ prompt }] = (await launchCheck({ ...ARGS, lines: ["performance"] })).calls;

    expect(prompt).toContain("--scale 10 --skip build");
    expect(prompt).toContain("More than 20%");
    expect(prompt).toContain("Never pass `--allow-busy`");
  });

  it("is a small piece of each line in a dry run", async () => {
    const { calls, report } = await launchCheck({ ...ARGS, dryRun: true });

    expect(report.dryRun).toBe(true);
    expect(calls).toHaveLength(8);
    for (const { prompt, label } of calls) expect(prompt, label).toContain("This is a dry run");
    expect(calls[6].prompt).toContain("--scale 1 --only pages --runs 1");
    expect(calls[6].prompt).not.toContain("--scale 10");
  });
});
