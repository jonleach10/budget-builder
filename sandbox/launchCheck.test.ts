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
const CHECKOUT = "/made-up/checkout";
const GUARD = { result: "passed", app: APP_URL, commit: COMMIT, checkout: CHECKOUT };
const ARGS = { guard: GUARD, shots: "/made-up/shots" };

type Schema = {
  type?: string;
  enum?: string[];
  properties?: Record<string, Schema>;
  required?: string[];
  items?: Schema;
};
type Call = { prompt: string; label: string; phase: string; schema: Schema };
type Finding = { title: string; rule: string; severity: string; steps: string[]; proof: string; why: string };
type Skipped = { what: string; why: string };
type LineResult = {
  line: string;
  finished: boolean;
  kept: (Finding & {
    severitiesDiffer: boolean;
    attackerSaid: { rule: string; severity: string; why: string };
    verifierSaid: { rule: string; severity: string; why: string };
  })[];
  dropped: (Finding & { droppedBecause: string })[];
  unverified: (Finding & { unverifiedBecause: string })[];
  covered: string[];
  notBuiltYet: Skipped[];
  couldNotRun: Skipped[];
  probes: string[];
  probesLeft: string[];
  otherFiles: string[];
};
type Report = { stopped: string | null; notRun: string[]; commit: string; dryRun: boolean; lines: LineResult[] };

const FOUND = {
  guardPassed: true,
  looksReal: false,
  findings: [],
  covered: ["a flow"],
  notBuiltYet: [],
  couldNotRun: [],
  probes: [],
  probesLeft: [],
};
const CHECKED = {
  guardPassed: true,
  looksReal: false,
  coverageHolds: true,
  verdicts: [],
  couldNotRun: [],
  probes: [],
  probesLeft: [],
};
const SKIPPED = { what: "the benchmark at scale 10", why: "the Mac was busy for two hours" };

function finding(title: string, rule = "other", severity = "low"): Finding {
  return { title, rule, severity, steps: [`open ${title}`], proof: "the attacker's proof", why: "the attacker's reason" };
}

function verdict(index: number, changes: object = {}) {
  return {
    finding: index,
    outcome: "reproduced",
    rule: "other",
    proof: "the verifier's proof",
    severity: "low",
    why: "the verifier's reason",
    ...changes,
  };
}

/** The clean answer for a call, unless a test gives its own by the call's label. */
type Answers = Record<string, object | null | (() => never)>;

/** Runs the workflow, and keeps every agent it asked for and how many ran at once. */
async function launchCheck(args: unknown, answers: Answers = {}) {
  const calls: Call[] = [];
  const logged: string[] = [];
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
    report = (await run(args, agent, (text: string) => logged.push(text))) as Report;
  } catch (error) {
    refusal = (error as Error).message;
  }
  const labels = calls.map(({ label }) => label);
  return { calls, labels, logged, mostOpen: () => mostOpen, refusal, report: report as Report };
}

async function oneLine(line: string, answers: Answers): Promise<LineResult> {
  const { report } = await launchCheck({ ...ARGS, lines: [line] }, answers);
  return report.lines[0];
}

/** What came of finding A, filed by the attacker as given, with the verifier's answer. */
function judged(filed: Finding, changes: object, checked: object = {}): Promise<LineResult> {
  return oneLine("security", {
    "attack security": { ...FOUND, findings: [filed] },
    "verify security": { ...CHECKED, verdicts: [verdict(0, changes)], ...checked },
  });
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
    ["no commit", { ...ARGS, guard: { ...GUARD, commit: undefined } }],
    ["no checkout", { ...ARGS, guard: { ...GUARD, checkout: undefined } }],
    ["a line that doesn't exist", { ...ARGS, lines: ["security", "hosted"] }],
    ["an empty list of lines", { ...ARGS, lines: [] }],
    ["a line's name on its own", { ...ARGS, lines: "security" }],
    ["no folder for pictures", { guard: GUARD }],
    ["a folder that isn't a full path", { ...ARGS, shots: "shots" }],
    ["the checkout as the folder for pictures", { ...ARGS, shots: CHECKOUT }],
    ["a folder for pictures inside the checkout", { ...ARGS, shots: `${CHECKOUT}/public` }],
    ["the same, in other letter case", { ...ARGS, shots: `${CHECKOUT.toUpperCase()}/public` }],
    ["the same, by a roundabout path", { ...ARGS, shots: "/made-up/shots/../checkout/public" }],
  ])("refuses %s", async (_name, args) => {
    const { calls, refusal } = await launchCheck(args);

    expect(refusal).toMatch(/^Refused: .* No agent was started\.$/);
    expect(calls).toEqual([]);
  });

  it("takes a pictures folder beside the checkout whose name starts the same", async () => {
    expect((await launchCheck({ ...ARGS, shots: `${CHECKOUT}-shots` })).refusal).toBeUndefined();
  });
});

describe("the agents", () => {
  it("are one attacker and then one verifier for each line, never two at once", async () => {
    const { labels, mostOpen, report } = await launchCheck(ARGS);

    expect(labels).toEqual(LINES.flatMap((line) => [`attack ${line}`, `verify ${line}`]));
    expect(mostOpen()).toBe(1);
    expect(report).toMatchObject({ stopped: null, notRun: [], commit: COMMIT, dryRun: false });
    expect(report.lines.map(({ line, finished }) => [line, finished])).toEqual(LINES.map((line) => [line, true]));
  });

  it("run only the lines asked for, in the usual order", async () => {
    const security = await launchCheck({ ...ARGS, lines: ["security"] });
    expect(security.labels).toEqual(["attack security", "verify security"]);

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

  it("get schemas whose required fields all exist, and whose top fields are all required", async () => {
    const { calls } = await launchCheck(ARGS);

    const check = (schema: Schema): void => {
      const properties = schema.properties ?? {};
      expect(Object.keys(properties)).toEqual(expect.arrayContaining(schema.required ?? []));
      Object.values(properties).forEach(check);
      if (schema.items) check(schema.items);
    };
    for (const { schema, label } of calls) {
      expect(schema.type).toBe("object");
      check(schema);
      expect([...(schema.required ?? [])].sort()).toEqual(Object.keys(schema.properties ?? {}).sort());
      expect(schema.required, label).toEqual(expect.arrayContaining(["guardPassed", "looksReal", "couldNotRun"]));
    }
    expect(calls[1].schema.properties?.verdicts.items?.properties?.outcome.enum).toEqual([
      "reproduced",
      "not reproduced",
      "could not try",
    ]);
  });
});

describe("a line is finished", () => {
  it("when what's left out isn't built yet, and says so", async () => {
    const notBuiltYet = [{ what: "Delete All Data", why: "Settings has no such button" }];
    const { report, logged } = await launchCheck(
      { ...ARGS, lines: ["bugs"] },
      { "attack bugs": { ...FOUND, notBuiltYet } },
    );

    expect(report.lines[0]).toMatchObject({ finished: true, notBuiltYet });
    expect(logged.join("\n")).toContain("not built yet: Delete All Data");
  });

  it.each([
    ["nothing was covered", { "attack bugs": { ...FOUND, covered: [] } }],
    ["the attacker couldn't run something", { "attack bugs": { ...FOUND, couldNotRun: [SKIPPED] } }],
    ["the verifier couldn't run something", { "verify bugs": { ...CHECKED, couldNotRun: [SKIPPED] } }],
    ["a finding has no verdict", { "attack bugs": { ...FOUND, findings: [finding("A")] } }],
    ["the attacker's guard refused", { "attack bugs": { ...FOUND, guardPassed: false } }],
    ["the verifier's guard refused", { "verify bugs": { ...CHECKED, guardPassed: false } }],
    ["what it covered didn't hold", { "verify bugs": { ...CHECKED, coverageHolds: false } }],
  ])("never when %s", async (_name, answers) => {
    expect((await oneLine("bugs", answers)).finished).toBe(false);
  });

  it("never when the whole benchmark was skipped, and the log names it", async () => {
    const { report, logged } = await launchCheck(
      { ...ARGS, lines: ["performance"] },
      { "attack performance": { ...FOUND, covered: [], couldNotRun: [SKIPPED] } },
    );

    expect(report.lines[0]).toMatchObject({ finished: false, couldNotRun: [SKIPPED] });
    expect(logged.join("\n")).toContain("performance (not finished)");
    expect(logged.join("\n")).toContain(`couldn't run: ${SKIPPED.what}`);
  });
});

describe("a finding", () => {
  it("is kept with the verifier's own proof, severity and reason, beside what the attacker said", async () => {
    const { kept } = await judged(finding("A"), { severity: "medium" });

    expect(kept).toEqual([
      {
        ...finding("A", "other", "medium"),
        proof: "the verifier's proof",
        why: "the verifier's reason",
        severitiesDiffer: true,
        attackerSaid: { rule: "other", severity: "low", why: "the attacker's reason" },
        verifierSaid: { rule: "other", severity: "medium", why: "the verifier's reason" },
      },
    ]);
  });

  it("isn't marked as a disagreement when both gave the same severity", async () => {
    expect((await judged(finding("A"), {})).kept[0].severitiesDiffer).toBe(false);
  });

  it.each([
    ["it wasn't reproduced", { outcome: "not reproduced", why: "the page is right" }, "the page is right"],
    ["it came with no proof", { proof: "  ", why: "nothing to show" }, "No proof was given. nothing to show"],
  ])("is dropped whole when %s", async (_name, changes, droppedBecause) => {
    const result = await judged(finding("A"), changes);

    expect(result).toMatchObject({ finished: true, kept: [], unverified: [] });
    expect(result.dropped).toEqual([{ ...finding("A"), droppedBecause }]);
  });

  it.each([
    ["couldn't try it", { outcome: "could not try", why: "the command was refused" }, {}, "the command was refused"],
    ["gave no verdict", { finding: 7 }, {}, "The verifier gave no verdict."],
    ["had its own guard refuse", { outcome: "not reproduced" }, { guardPassed: false }, "The verifier's guard refused."],
  ])("is unverified, never dropped, when the verifier %s", async (_name, changes, checked, unverifiedBecause) => {
    const result = await judged(finding("A"), changes, checked);

    expect(result).toMatchObject({ finished: false, kept: [], dropped: [] });
    expect(result.unverified).toEqual([{ ...finding("A"), unverifiedBecause }]);
  });

  describe.each([
    ["cross-user-read", "high"],
    ["audit-shipped", "high"],
    ["copyleft-shipped", "high"],
    ["speed-budget", "medium"],
    ["license", "medium"],
  ])("under %s", (rule, severity) => {
    it.each([
      ["both agents name it", rule, rule],
      ["only the attacker names it", rule, "other"],
      ["only the verifier names it", "other", rule],
    ])(`is ${severity} when %s`, async (_name, filed, named) => {
      const { kept } = await judged(finding("A", filed), { rule: named });

      expect(kept[0]).toMatchObject({ rule, severity });
    });
  });

  it("takes the higher severity when the agents name two fixed rules", async () => {
    const { kept } = await judged(finding("A", "license"), { rule: "copyleft-shipped" });

    expect(kept[0]).toMatchObject({ rule: "copyleft-shipped", severity: "high" });
  });

  it("keeps its fixed severity while it's unverified", async () => {
    const { unverified } = await judged(finding("A", "cross-user-read"), { outcome: "could not try" });

    expect(unverified[0].severity).toBe("high");
  });
});

describe("the whole run stops", () => {
  const REAL = "MUSTER REAL-LOOKING ROW 41.17";
  const leaky = { ...finding(REAL), proof: REAL };

  it.each([
    ["the attacker's guard refused", { "attack bugs": { ...FOUND, guardPassed: false } }, ["attack bugs"], /attacker's guard refused/],
    ["the verifier's guard refused", { "verify bugs": { ...CHECKED, guardPassed: false } }, ["attack bugs", "verify bugs"], /verifier's guard refused/],
    ["the attacker saw a row that looks real", { "attack bugs": { ...FOUND, looksReal: true } }, ["attack bugs"], /looks real/],
    ["the verifier saw a row that looks real", { "verify bugs": { ...CHECKED, looksReal: true } }, ["attack bugs", "verify bugs"], /looks real/],
  ])("when %s, and lists the lines that never ran", async (_name, answers, started, why) => {
    const { labels, logged, report } = await launchCheck({ ...ARGS, lines: ["bugs", "security", "performance"] }, answers);

    expect(labels).toEqual(started);
    expect(report.stopped).toMatch(/bugs/);
    expect(report.stopped).toMatch(why);
    expect(report.notRun).toEqual(["security", "performance"]);
    expect(report.lines.map(({ line, finished }) => [line, finished])).toEqual([["bugs", false]]);
    expect(Object.keys(report)[0]).toBe("stopped");
    expect(logged.join("\n")).toContain(report.stopped);
  });

  it("without repeating the row, even if the agent did", async () => {
    const skipped = [{ what: REAL, why: REAL }];
    const attacker = await launchCheck(ARGS, {
      "attack features": { ...FOUND, looksReal: true, findings: [leaky], covered: [REAL], couldNotRun: skipped, notBuiltYet: skipped },
    });
    const verifier = await launchCheck(ARGS, {
      "attack features": { ...FOUND, findings: [finding("A")] },
      "verify features": { ...CHECKED, looksReal: true, verdicts: [verdict(0, { proof: REAL, why: REAL })], couldNotRun: skipped },
    });

    for (const { report, logged } of [attacker, verifier]) {
      expect(JSON.stringify([report, logged])).not.toContain("REAL-LOOKING");
    }
    expect(verifier.report.lines[0].unverified.map(({ title }) => title)).toEqual(["A"]);
  });
});

describe("an agent that's lost", () => {
  const stopped = () => {
    throw new Error("The token target was reached.");
  };

  it.each([
    ["ends without an answer", null],
    ["can't be started", stopped],
  ])("leaves its line unfinished when the attacker %s, and the next line still runs", async (_name, answer) => {
    const { labels, report } = await launchCheck({ ...ARGS, lines: ["features", "bugs"] }, { "attack features": answer });

    expect(labels).toEqual(["attack features", "attack bugs", "verify bugs"]);
    expect(report.lines.map(({ finished }) => finished)).toEqual([false, true]);
  });

  it("leaves the attacker's findings unverified when it's the verifier", async () => {
    const result = await oneLine("bugs", {
      "attack bugs": { ...FOUND, findings: [finding("A")] },
      "verify bugs": null,
    });

    expect(result).toMatchObject({ finished: false, kept: [], dropped: [] });
    expect(result.unverified).toEqual([{ ...finding("A"), unverifiedBecause: "The verifier never answered." }]);
  });
});

describe("probe files", () => {
  const probe = (name: string) => `sandbox/flows/launch-probe-bugs-${name}.spec.ts`;

  it("are all listed, with what either agent left behind", async () => {
    const result = await oneLine("bugs", {
      "attack bugs": { ...FOUND, probes: [probe("a"), probe("b")], probesLeft: [probe("b")] },
      "verify bugs": { ...CHECKED, probes: [probe("c")], probesLeft: [probe("c"), probe("b")] },
    });

    expect(result.probes).toEqual([probe("a"), probe("b"), probe("c")]);
    expect(result.probesLeft).toEqual([probe("b"), probe("c")]);
  });

  it("the attacker left stay listed when the verifier's guard refused", async () => {
    const result = await oneLine("bugs", {
      "attack bugs": { ...FOUND, probes: [probe("a")], probesLeft: [probe("a")] },
      "verify bugs": { ...CHECKED, guardPassed: false },
    });

    expect(result.probesLeft).toEqual([probe("a")]);
  });

  it("are the only files listed for deleting", async () => {
    const others = [
      "app/layout.tsx",
      "probe-someone-elses-debugging.js",
      "launch-probe-x/../app/layout.tsx",
      "/elsewhere/launch-probe-a.js",
    ];
    const result = await oneLine("bugs", {
      "attack bugs": { ...FOUND, probes: [...others, probe("a")], probesLeft: [...others, probe("a")] },
    });

    expect(result.probesLeft).toEqual([probe("a")]);
    expect(result.otherFiles).toEqual(others);
  });
});

describe("what the agents are told", () => {
  /** Built by tickets that hadn't merged when this was written. The texts say to look first. */
  const NOT_BUILT_YET = ["sandbox:restore"];

  const everyCall = async () => [
    ...(await launchCheck(ARGS)).calls,
    ...(await launchCheck({ ...ARGS, dryRun: true })).calls,
  ];
  const promptsFor = async (line: string, dryRun = false) =>
    (await launchCheck({ ...ARGS, lines: [line], dryRun })).calls.map(({ prompt }) => prompt);

  it.each([
    ["the guard", "Run `npm run sandbox:guard` first"],
    ["the commit", COMMIT],
    ["the folder", CHECKOUT],
    ["the three addresses", "only `http://127.0.0.1:3100`, `http://127.0.0.1:3101` and `http://127.0.0.1:54321`"],
    ["what's out of bounds", "Never a hosted address, never port 3000, never a `.env` file"],
    ["to change nothing", "Change no tracked file. Commit nothing. Write nothing to GitHub."],
    ["to leave the secret key alone", "Never use the sandbox's secret key"],
    ["to stop at a real row", "return looksReal true"],
    ["to stop at a refusal", "never got round"],
    ["to start from a fresh seed", "npm run sandbox:seed"],
    ["the name for a probe", "launch-probe-<line>-<what>"],
    ["what it may delete", "Delete only an untracked file whose name starts with `launch-probe-` and that you wrote"],
    ["the longest limit for a background task", "7200000"],
    ["how to stop its server", "`kill <that number>`"],
    ["what to do when the port stays busy", "Never kill something you didn't start"],
    ["what a stopped server means", "A server that was stopped isn't a finding"],
    ["when to leave the port alone", "don't use the port until you've started your own again"],
    ["to report a paused login service", "If it says Paused"],
  ])("includes %s, for all eight and in a dry run", async (_name, text) => {
    for (const { prompt, label } of await everyCall()) expect(prompt, label).toContain(text);
  });

  it("names no address off this Mac, and no home folder", async () => {
    for (const { prompt, label } of await everyCall()) {
      for (const [address] of prompt.matchAll(/https?:\/\/[^\s`"',)]+/g)) {
        expect(address, label).toMatch(/^http:\/\/127\.0\.0\.1:(3100|3101|54321)(\/|$)/);
      }
      expect(prompt, label).not.toMatch(/\/Users\/|\/home\/|supabase\.co|vercel\.app/);
    }
  });

  it("lets only the full security line leave this Mac, with four exact lookups", async () => {
    for (const { prompt, label } of await everyCall()) expect(prompt, label).not.toMatch(/exception/i);

    const lookups = [
      "`npm audit --omit=dev`",
      "`npm audit`",
      `\`gh run list --workflow CI --commit ${COMMIT} --json databaseId,conclusion\``,
      "`gh run view <id> --json jobs`",
    ];
    for (const prompt of await promptsFor("security")) for (const lookup of lookups) expect(prompt).toContain(lookup);
    const others = [...(await promptsFor("bugs")), ...(await promptsFor("security", true))];
    for (const prompt of others) expect(prompt).not.toMatch(/npm audit`|gh run/);
  });

  it("names only commands and files that exist, apart from the ones it says to look for", async () => {
    const { scripts } = JSON.parse(readFileSync("package.json", "utf8")) as { scripts: Record<string, string> };
    const calls = await everyCall();
    for (const { prompt, label } of calls) {
      const named = [...prompt.matchAll(/npm run ([\w:]+)/g)].map(([, name]) => name);
      expect([...Object.keys(scripts), ...NOT_BUILT_YET], label).toEqual(expect.arrayContaining(named));
    }
    for (const file of [
      "bench/results/q-compare-base-scale10-to-head-scale10.md",
      "sandbox/flows/flow-list.md",
      "features/import/uploadLimit.ts",
    ]) {
      expect(calls.some(({ prompt }) => prompt.includes(file)), file).toBe(true);
      expect(existsSync(file), file).toBe(true);
    }
  });

  it("gives the verifier the same work, and the findings by number", async () => {
    const { calls } = await launchCheck(
      { ...ARGS, lines: ["bugs"] },
      { "attack bugs": { ...FOUND, findings: [finding("A made-up title")], couldNotRun: [SKIPPED] } },
    );

    const [attack, verify] = calls.map(({ prompt }) => prompt);
    expect(attack).toContain("many files at once");
    expect(verify).toContain("many files at once");
    expect(verify).toContain("Try to show that each one is wrong");
    expect(verify).toContain('"finding": 0');
    expect(verify).toContain("A made-up title");
    expect(verify).toContain(SKIPPED.what);
  });

  it.each([
    ["the full run", false],
    ["a dry run", true],
  ])("holds the whole license rule in %s, and reports the accepted groups in anything shipped", async (_name, dryRun) => {
    for (const prompt of await promptsFor("security", dryRun)) {
      expect(prompt).toContain("Allowed anywhere: MIT, Apache-2.0");
      expect(prompt).toContain("`sentry` (FSL-1.1-Apache-2.0)");
      expect(prompt).toContain(
        "`eslint-plugin-sonarjs` and `@sonarsource/analyzer-commons-configurations` (LGPL-3.0-only)",
      );
      expect(prompt).toContain("for build and check tools only");
      expect(prompt).toContain("Report either license in anything the app ships");
    }
  });

  it("holds speed to December's numbers plus 20%, at one scale, and never on a busy Mac", async () => {
    const [prompt] = await promptsFor("performance");

    expect(prompt).toContain("--scale 10 --skip build");
    expect(prompt).toContain("--label launch-check-again --scale 10 --only <section>");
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

describe("git", () => {
  it("ignores the launch check's probes, and no one else's", () => {
    const rules = readFileSync(".gitignore", "utf8").split("\n");

    expect(rules).toContain("launch-probe-*");
    expect(rules).not.toContain("probe-*");
  });
});
