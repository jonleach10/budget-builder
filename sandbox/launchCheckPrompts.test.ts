import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ARGS, CHECKOUT, COMMIT, finding, FOUND, launchCheck } from "./launchCheckHarness.ts";

/** What the launch check tells its agents. It shows the words, not what a real agent does with them. */

const everyCall = async () => [
  ...(await launchCheck(ARGS)).calls,
  ...(await launchCheck({ ...ARGS, dryRun: true })).calls,
];
const promptsFor = async (line: string, dryRun = false) =>
  (await launchCheck({ ...ARGS, lines: [line], dryRun })).calls.map(({ prompt }) => prompt);

describe("every agent, in a full run and a dry run", () => {
  it.each([
    ["the guard", "Run `npm run sandbox:guard` first"],
    ["when to stop at the guard", "If it refuses, or names another commit or folder, return guardPassed false and stop. Don't fix it"],
    ["what counts as built", "Built means that a screen, a command or a flow file has it"],
    ["to test what its work names, built or not", "where your work names a table or a function, test it like the rest"],
    ["the commit", COMMIT],
    ["the folder", CHECKOUT],
    ["the three addresses", "only `http://127.0.0.1:3100`, `http://127.0.0.1:3101` and `http://127.0.0.1:54321`"],
    ["what's out of bounds", "Never a hosted address, never port 3000, never a `.env` file"],
    ["to change nothing", "Change no tracked file. Commit nothing. Write nothing to GitHub."],
    ["to leave the secret key alone", "Never use the sandbox's secret key"],
    ["to stop at a real row", "return looksReal true"],
    ["to say only the rule of what it had found by then", "only its rule"],
    ["to stop at a refusal", "never got round"],
    ["what the verifier puts in couldNotRun", "The verifier lists only findings and rechecks it couldn't do"],
    ["to start from a fresh seed", "npm run sandbox:seed"],
    ["the only path for a probe", "`sandbox/flows/launch-probe-<line>-<what>.spec.ts`"],
    ["that a flows run resets the rows", "Every flows run first puts the seeded rows back"],
    ["how to look at stored odd rows", "`npm run sandbox:shot -- <path> --prod`"],
    ["what it may delete", "Delete only an untracked file whose name starts with `launch-probe-` and that you wrote"],
    ["what to do when a clean-up is refused", "If an `rm` is refused, try no more of them, don't ask, and don't delete the file another way"],
    ["to look in folders for what's left", '":(glob)**/launch-probe-*/**"'],
    ["the longest limit for a background task", "7200000"],
    ["to check that its own server is the one that answers", "check that your background task is still running"],
    ["to check the server's folder", "`lsof -a -p <that number> -d cwd`"],
    ["how to stop its server", "`kill <that number>`"],
    ["what to do when the port stays busy", "Never kill something you didn't start"],
    ["what a stopped server means", "A server that was stopped isn't a finding"],
    ["when to leave the port alone", "don't use the port until you've started your own again"],
    ["to report a paused login service", "If it says Paused"],
  ])("is told %s", async (_name, text) => {
    for (const { prompt, label } of await everyCall()) expect(prompt, label).toContain(text);
  });

  it("gets no address off this Mac, and no home folder", async () => {
    for (const { prompt, label } of await everyCall()) {
      for (const [address] of prompt.matchAll(/https?:\/\/[^\s`"',)]+/g)) {
        expect(address, label).toMatch(/^http:\/\/127\.0\.0\.1:(3100|3101|54321)(\/|$)/);
      }
      expect(prompt, label).not.toMatch(/\/Users\/|\/home\/|supabase\.co|vercel\.app/);
    }
  });

  it("gets only commands and files that exist", async () => {
    const { scripts } = JSON.parse(readFileSync("package.json", "utf8")) as { scripts: Record<string, string> };
    const calls = await everyCall();
    for (const { prompt, label } of calls) {
      const named = [...prompt.matchAll(/npm run ([\w:]+)/g)].map(([, name]) => name);
      expect(Object.keys(scripts), label).toEqual(expect.arrayContaining(named));
    }
    for (const file of [
      "bench/results/q-compare-base-scale10-to-head-scale10.md",
      "sandbox/flows/flow-list.md",
      "features/import/uploadLimit.ts",
      "sandbox/flows/databaseFaults.ts",
    ]) {
      expect(calls.some(({ prompt }) => prompt.includes(file)), file).toBe(true);
      expect(existsSync(file), file).toBe(true);
    }
  });
});

describe("the verifier", () => {
  it("gets the same work, the findings by number, and what wasn't run or built", async () => {
    const skipped = { what: "the benchmark at scale 10", why: "the Mac was busy" };
    const missing = { what: "Delete All Data", why: "no such button" };
    const { calls } = await launchCheck(
      { ...ARGS, lines: ["bugs"] },
      { "attack bugs": { ...FOUND, findings: [finding("A made-up title")], couldNotRun: [skipped], notBuiltYet: [missing] } },
    );

    const [attack, verify] = calls.map(({ prompt }) => prompt);
    expect(attack).toContain("many files at once");
    expect(verify).toContain("many files at once");
    expect(verify).toContain("Try to show that each one is wrong");
    expect(verify).toContain('"finding": 0');
    for (const text of ["A made-up title", skipped.what, missing.what]) expect(verify).toContain(text);
  });

  it("is asked to look for what's called not built yet, and to say what it redid", async () => {
    const [, verify] = await promptsFor("bugs");

    expect(verify).toContain("Look for everything in notBuiltYet yourself");
    expect(verify).toContain("foundBuilt");
    expect(verify).toContain("Put each one in redone");
  });
});

describe("a line's own work", () => {
  it("lets only the full security line leave this Mac, with five exact lookups that rule 3 allows", async () => {
    for (const { prompt, label } of await everyCall()) expect(prompt, label).not.toMatch(/exception/i);

    const lookups = [
      "They're allowed, although rule 3 names three addresses only",
      "`npm audit --omit=dev`",
      "`npm audit`",
      "`npm outdated`",
      `\`gh run list --workflow CI --commit ${COMMIT} --json databaseId,conclusion\``,
      "`gh run view <id> --json jobs`",
    ];
    for (const prompt of await promptsFor("security")) for (const lookup of lookups) expect(prompt).toContain(lookup);
    const others = [...(await promptsFor("bugs")), ...(await promptsFor("security", true))];
    for (const prompt of others) expect(prompt).not.toMatch(/npm audit`|npm outdated|gh run|although rule 3/);
  });

  it("tries the delete that must fail while there are rows, before the one that empties them", async () => {
    for (const prompt of await promptsFor("bugs")) {
      expect(prompt).toContain("first add a trip with a category, a savings balance and a split");
      const calls = ["Before the code. It has to refuse", "refused. Take that right", "with the right given back. It has to remove"];
      const places = calls.map((call) => prompt.indexOf(call));
      expect(places).not.toContain(-1);
      expect(places).toEqual([...places].sort((one, other) => one - other));
    }
  });

  it("imports a large statement, and looks for packages that are deprecated or a major version behind", async () => {
    for (const prompt of await promptsFor("bugs")) expect(prompt).toContain("a statement with about 5,000 rows");
    for (const prompt of await promptsFor("security")) {
      expect(prompt).toContain("A package the app ships that is deprecated is a finding");
      expect(prompt).toContain("One that is a major version behind goes in covered, by name");
    }
  });

  it("looks at stored odd rows without a flows run", async () => {
    for (const prompt of await promptsFor("bugs")) {
      expect(prompt).toContain("`missing-rate` and `half-failed-move` change stored rows");
      expect(prompt).toContain("never through a flows run");
    }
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
