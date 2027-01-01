import { readFileSync } from "node:fs";
import { APP_URL } from "./guard.ts";

/**
 * Runs .claude/workflows/launch-check.js with made-up agents. Claude Code runs
 * the file as the body of an async function, with `agent`, `args` and `log`
 * given to it, so this does the same. No real agent, server or sandbox starts.
 */

export const SCRIPT = readFileSync(new URL("../.claude/workflows/launch-check.js", import.meta.url), "utf8");
export const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor as new (
  ...parts: string[]
) => (...given: unknown[]) => Promise<unknown>;

export const COMMIT = "0123456789abcdef0123456789abcdef01234567";
export const CHECKOUT = "/made-up/checkout";
export const GUARD = { result: "passed", app: APP_URL, commit: COMMIT, checkout: CHECKOUT };
export const ARGS = { guard: GUARD, shots: "/made-up/shots" };

export type Schema = {
  type?: string;
  enum?: string[];
  properties?: Record<string, Schema>;
  required?: string[];
  items?: Schema;
};
type Call = { prompt: string; label: string; phase: string; schema: Schema };
type Finding = { title: string; rule: string; severity: string; steps: string[]; proof: string; why: string };
type Verdict = Omit<Finding, "title" | "steps"> & { finding: number; outcome: string };
type Skipped = { what: string; why: string };
type Listed = Finding & {
  attackerSaid: { rule: string; severity: string; why: string };
  verifierSaid: Verdict[];
  severitiesDiffer: boolean;
};
export type LineResult = {
  line: string;
  finished: boolean;
  unfinishedBecause: string[];
  kept: Listed[];
  dropped: (Listed & { droppedBecause: string })[];
  unverified: (Listed & { unverifiedBecause: string })[];
  covered: string[];
  redone: object[];
  notBuiltYet: Skipped[];
  couldNotRun: Skipped[];
  withheld: { agent: string; findings: number; rules: string[] }[];
  probes: string[];
  probesLeft: string[];
  otherFiles: string[];
};
type Report = { stopped: string | null; notRun: string[]; commit: string; dryRun: boolean; lines: LineResult[] };

export const REDONE = { what: "a flow", held: true, saw: "the same", rule: "other", severity: "low" };
export const FOUND = {
  guardPassed: true,
  looksReal: false,
  findings: [],
  covered: ["a flow"],
  notBuiltYet: [],
  couldNotRun: [],
  probes: [],
  probesLeft: [],
};
export const CHECKED = {
  guardPassed: true,
  looksReal: false,
  redone: [REDONE],
  verdicts: [],
  foundBuilt: [],
  couldNotRun: [],
  probes: [],
  probesLeft: [],
};

export function finding(title: string, rule = "other", severity = "low"): Finding {
  return { title, rule, severity, steps: [`open ${title}`], proof: "the attacker's proof", why: "the attacker's reason" };
}

export function verdict(index: number, changes: Partial<Verdict> = {}): Verdict {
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
export type Answers = Record<string, object | null | (() => never)>;

/** Runs the workflow, and keeps every agent it asked for and how many ran at once. */
export async function launchCheck(args: unknown, answers: Answers = {}) {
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
  return { calls, labels, logged: logged.join("\n"), mostOpen: () => mostOpen, refusal, report: report as Report };
}

export async function oneLine(line: string, answers: Answers): Promise<LineResult> {
  const { report } = await launchCheck({ ...ARGS, lines: [line] }, answers);
  return report.lines[0];
}
