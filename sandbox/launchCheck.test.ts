import { describe, expect, it } from "vitest";
import {
  ARGS,
  AsyncFunction,
  CHECKED,
  CHECKOUT,
  COMMIT,
  finding,
  FOUND,
  GUARD,
  launchCheck,
  type LineResult,
  oneLine,
  REDONE,
  type Schema,
  SCRIPT,
  verdict,
} from "./launchCheckHarness.ts";

/** What the launch check starts, and what it makes of the answers. The prompts have their own file. */

const LINES = ["features", "bugs", "security", "performance"];
const SKIPPED = { what: "the benchmark at scale 10", why: "the Mac was busy for two hours" };
const probe = (name: string) => `sandbox/flows/launch-probe-bugs-${name}.spec.ts`;

/** What came of finding A, filed by the attacker as given, with the verifier's verdicts. */
function judged(
  filed: ReturnType<typeof finding>,
  verdicts: ReturnType<typeof verdict>[],
  checked: object = {},
): Promise<LineResult> {
  return oneLine("security", {
    "attack security": { ...FOUND, findings: [filed] },
    "verify security": { ...CHECKED, verdicts, ...checked },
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
    ["a dry run given as text", { ...ARGS, dryRun: "false" }],
    ["line for lines", { ...ARGS, line: ["security"] }],
    ["dryrun for dryRun", { ...ARGS, dryrun: true }],
    ["no folder for pictures", { guard: GUARD }],
    ["a folder that isn't a full path", { ...ARGS, shots: "shots" }],
    ["the whole disk as the folder for pictures", { ...ARGS, shots: "/" }],
    ["the checkout as the folder for pictures", { ...ARGS, shots: CHECKOUT }],
    ["a folder for pictures inside the checkout", { ...ARGS, shots: `${CHECKOUT}/public` }],
    ["the same, in other letter case", { ...ARGS, shots: `${CHECKOUT.toUpperCase()}/public` }],
    ["the same, by a roundabout path", { ...ARGS, shots: "/made-up/shots/../checkout/public" }],
    ["the same, with a doubled slash", { ...ARGS, shots: "/made-up//checkout/public" }],
    ["the same, with a doubled first slash", { ...ARGS, shots: "//made-up/checkout/public" }],
    ["the same, with a dot in the way", { ...ARGS, shots: "/made-up/./checkout/public" }],
  ])("refuses %s", async (_name, args) => {
    const { calls, refusal } = await launchCheck(args);

    expect(refusal).toMatch(/^Refused: .* No agent was started\.$/);
    expect(calls).toEqual([]);
  });

  it.each([`${CHECKOUT}-shots`, `${CHECKOUT}-shots/`])("takes %s, which only starts like the checkout", async (shots) => {
    expect((await launchCheck({ ...ARGS, shots })).refusal).toBeUndefined();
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
      const clean = label.startsWith("attack") ? FOUND : CHECKED;
      expect(Object.keys(clean).sort(), label).toEqual([...(schema.required ?? [])].sort());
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
    const { report, logged } = await launchCheck({ ...ARGS, lines: ["bugs"] }, { "attack bugs": { ...FOUND, notBuiltYet } });

    expect(report.lines[0]).toMatchObject({ finished: true, unfinishedBecause: [], notBuiltYet });
    expect(logged).toContain("not built yet: Delete All Data");
  });

  it("when a probe's clean-up was refused, because its work was still done", async () => {
    const left = [probe("a")];
    const result = await oneLine("bugs", { "attack bugs": { ...FOUND, probes: left, probesLeft: left } });

    expect(result).toMatchObject({ finished: true, probesLeft: left });
  });

  it.each([
    ["nothing was covered", { "attack bugs": { ...FOUND, covered: [] } }, "The attacker covered nothing."],
    ["the attacker couldn't run something", { "attack bugs": { ...FOUND, couldNotRun: [SKIPPED] } }, `Couldn't run: ${SKIPPED.what}.`],
    ["the verifier couldn't run something", { "verify bugs": { ...CHECKED, couldNotRun: [SKIPPED] } }, `Couldn't run: ${SKIPPED.what}.`],
    ["a finding has no verdict", { "attack bugs": { ...FOUND, findings: [finding("A")] } }, "1 finding isn't verified."],
    ["the attacker's guard refused", { "attack bugs": { ...FOUND, guardPassed: false } }, "The attacker's guard refused, or named another commit or folder."],
    ["the verifier's guard refused", { "verify bugs": { ...CHECKED, guardPassed: false } }, "The verifier's guard refused, or named another commit or folder."],
    ["the attacker never answered", { "attack bugs": null }, "The attacker never answered."],
    ["the verifier never answered", { "verify bugs": null }, "The verifier never answered."],
    ["the verifier rechecked nothing", { "verify bugs": { ...CHECKED, redone: [] } }, "The verifier rechecked nothing."],
    [
      "something called not built yet is there",
      { "verify bugs": { ...CHECKED, foundBuilt: [{ what: "bench/", why: "it's in this checkout" }] } },
      "Called not built yet, but it's there: bench/.",
    ],
  ])("never when %s, and gives the reason", async (_name, answers, reason) => {
    const { report, logged } = await launchCheck({ ...ARGS, lines: ["bugs"] }, answers);

    expect(report.lines[0].finished).toBe(false);
    expect(report.lines[0].unfinishedBecause).toContain(reason);
    expect(logged).toContain("bugs (not finished)");
    expect(logged).toContain(reason);
  });
});

describe("a clean result the verifier disproved", () => {
  const claim = "the second user can't read the owner's rows";

  it("is listed as an unverified finding, with what the verifier saw", async () => {
    const redone = [REDONE, { what: claim, held: false, saw: "three made-up rows came back", rule: "cross-user-read", severity: "low" }];
    const { report, logged } = await launchCheck(
      { ...ARGS, lines: ["security"] },
      { "attack security": { ...FOUND, covered: ["a flow", claim] }, "verify security": { ...CHECKED, redone } },
    );
    const [result] = report.lines;

    expect(result).toMatchObject({ finished: false, redone });
    expect(result.unverified).toHaveLength(1);
    expect(result.unverified[0]).toMatchObject({
      title: `Didn't hold: ${claim}`,
      proof: "three made-up rows came back",
      rule: "cross-user-read",
      severity: "high",
      unverifiedBecause: "The attacker said this held, and the verifier saw that it didn't. Nobody has checked the verifier.",
    });
    expect(logged).toContain("1 unverified");
  });
});

describe("a finding", () => {
  it("is kept with the verifier's own proof, severity and reason, beside what both said", async () => {
    const said = verdict(0, { severity: "medium" });
    const { kept } = await judged(finding("A"), [said]);

    expect(kept).toEqual([
      {
        ...finding("A", "other", "medium"),
        proof: "the verifier's proof",
        why: "the verifier's reason",
        severitiesDiffer: true,
        attackerSaid: { rule: "other", severity: "low", why: "the attacker's reason" },
        verifierSaid: [said],
      },
    ]);
  });

  it("isn't marked as a disagreement when both gave the same severity", async () => {
    expect((await judged(finding("A"), [verdict(0)])).kept[0].severitiesDiffer).toBe(false);
  });

  it("is dropped whole when the verifier saw something else, with what that was", async () => {
    const said = verdict(0, { outcome: "not reproduced", proof: "SAW THIS INSTEAD", why: "the page is right" });
    const result = await judged(finding("A"), [said]);

    expect(result).toMatchObject({ finished: true, kept: [], unverified: [] });
    expect(result.dropped).toHaveLength(1);
    expect(result.dropped[0]).toMatchObject({ ...finding("A"), verifierSaid: [said], droppedBecause: "the page is right" });
  });

  it.each([
    ["couldn't try it", [verdict(0, { outcome: "could not try", why: "the command was refused" })], {}, "the command was refused"],
    ["gave no verdict", [verdict(7)], {}, "The verifier gave no verdict."],
    ["gave two verdicts", [verdict(0, { outcome: "not reproduced" }), verdict(0)], {}, "The verifier gave more than one verdict."],
    ["dropped it with nothing to show", [verdict(0, { outcome: "not reproduced", proof: " " })], {}, "The verifier gave no proof."],
    ["reproduced it with nothing to show", [verdict(0, { proof: "" })], {}, "The verifier gave no proof."],
    ["had its own guard refuse", [verdict(0, { outcome: "not reproduced" })], { guardPassed: false }, "The verifier's guard refused, or named another commit or folder."],
  ])("is unverified, never dropped, when the verifier %s", async (_name, verdicts, checked, unverifiedBecause) => {
    const result = await judged(finding("A"), verdicts, checked);

    expect(result).toMatchObject({ finished: false, kept: [], dropped: [] });
    expect(result.unverified).toHaveLength(1);
    expect(result.unverified[0]).toMatchObject({ ...finding("A"), unverifiedBecause });
    expect(result.unverified[0].verifierSaid).toEqual(verdicts.filter((one) => one.finding === 0));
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
    ])(`is ${severity} when %s, whether kept, dropped or unverified`, async (_name, filed, named) => {
      const outcomes = ["reproduced", "not reproduced", "could not try"];
      const results = await Promise.all(outcomes.map((outcome) => judged(finding("A", filed), [verdict(0, { rule: named, outcome })])));

      expect([results[0].kept[0], results[1].dropped[0], results[2].unverified[0]]).toMatchObject([
        { rule, severity },
        { rule, severity },
        { rule, severity },
      ]);
    });
  });

  it("takes the higher severity when the agents name two fixed rules", async () => {
    const { kept } = await judged(finding("A", "license"), [verdict(0, { rule: "copyleft-shipped" })]);

    expect(kept[0]).toMatchObject({ rule: "copyleft-shipped", severity: "high" });
  });

  it("shows a disagreement on severity while it's unverified", async () => {
    const { unverified } = await judged(finding("A"), [verdict(0, { outcome: "could not try", severity: "high" })]);

    expect(unverified[0]).toMatchObject({ severity: "low", severitiesDiffer: true, verifierSaid: [{ severity: "high" }] });
  });
});

describe("the whole run stops", () => {
  const REAL = "MUSTER REAL-LOOKING ROW 41.17";
  const leaky = { ...finding(REAL, "cross-user-read"), proof: REAL };

  it.each([
    ["the attacker's guard refused", { "attack bugs": { ...FOUND, guardPassed: false } }, ["attack bugs"], /attacker's guard refused, or named another commit or folder, .* the folder Claude runs in, so that has to be \//],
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
    expect(logged).toContain(report.stopped);
  });

  it("without repeating the row, even if the agent did, but with a count of what's left out", async () => {
    const skipped = [{ what: REAL, why: REAL }];
    const attacker = await launchCheck(ARGS, {
      "attack features": { ...FOUND, looksReal: true, findings: [leaky, { ...leaky, rule: REAL }], covered: [REAL], couldNotRun: skipped, notBuiltYet: skipped },
    });
    const verifier = await launchCheck(ARGS, {
      "attack features": { ...FOUND, findings: [finding("A")] },
      "verify features": {
        ...CHECKED,
        looksReal: true,
        verdicts: [verdict(0, { proof: REAL, why: REAL })],
        redone: [{ ...REDONE, held: false, what: REAL, saw: REAL }],
        foundBuilt: skipped,
        couldNotRun: skipped,
      },
    });

    for (const { report, logged } of [attacker, verifier]) {
      expect(JSON.stringify([report, logged])).not.toContain("REAL-LOOKING");
    }
    expect(attacker.report.lines[0].withheld).toEqual([{ agent: "attacker", findings: 2, rules: ["cross-user-read"] }]);
    expect(attacker.logged).toContain("2 findings withheld (cross-user-read)");
    expect(verifier.report.lines[0].withheld).toEqual([{ agent: "verifier", findings: 2, rules: ["other"] }]);
    expect(verifier.report.lines[0].unverified.map(({ title }) => title)).toEqual(["A"]);
  });

  it("at a real row, saying what may still show it and to leave the sandbox up", async () => {
    const attacker = await launchCheck(ARGS, { "attack features": { ...FOUND, looksReal: true } });
    const verifier = await launchCheck(ARGS, { "verify features": { ...CHECKED, looksReal: true } });

    for (const { report } of [attacker, verifier]) {
      expect(report.stopped).toContain(`The pictures in ${ARGS.shots} may show it`);
      expect(report.stopped).toContain("Don't run npm run sandbox:down until the owner has looked");
    }
    expect(verifier.report.stopped).toContain("The attacker worked on the same rows, so its text below may show it too");
    expect(attacker.report.stopped).not.toContain("The attacker worked on the same rows");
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
    expect(result.unverified[0]).toMatchObject({ ...finding("A"), unverifiedBecause: "The verifier never answered." });
  });
});

describe("probe files", () => {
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

  it("are the only files listed for deleting, also when given by their full path", async () => {
    const others = [
      "app/layout.tsx",
      "probe-someone-elses-debugging.js",
      "launch-probe-at-the-root.js",
      "app/launch-probe-x/page.tsx",
      "sandbox/flows/launch-probe-x/../../../app/layout.tsx",
      "/elsewhere/sandbox/flows/launch-probe-a.spec.ts",
    ];
    const result = await oneLine("bugs", {
      "attack bugs": { ...FOUND, probes: [...others, probe("a")], probesLeft: [...others, `${CHECKOUT}/${probe("a")}`] },
    });

    expect(result.probes).toContain(probe("a"));
    expect(result.probesLeft).toEqual([probe("a")]);
    expect(result.otherFiles).toEqual(others);
  });

  it("left by an earlier agent are named to every later guard, and nothing else is", async () => {
    const plain = "Run `npm run sandbox:guard` first";
    const { calls, report } = await launchCheck(
      { ...ARGS, lines: ["bugs", "security"] },
      {
        "attack bugs": { ...FOUND, probesLeft: [probe("a"), "app/launch-probe-x/page.tsx"] },
        "verify bugs": { ...CHECKED, probesLeft: [probe("a"), probe("b")] },
      },
    );
    const [first, ...later] = calls.map(({ prompt }) => prompt);

    expect(first).toContain(plain);
    expect(later[0]).toContain(`Run \`npm run sandbox:guard -- --left ${probe("a")}\` first`);
    for (const prompt of later.slice(1)) {
      expect(prompt).toContain(`Run \`npm run sandbox:guard -- --left ${probe("a")} ${probe("b")}\` first`);
    }
    for (const prompt of later) expect(prompt).not.toContain(plain);
    expect(report.lines.map(({ finished }) => finished)).toEqual([true, true]);
  });
});
